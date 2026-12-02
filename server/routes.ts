import express, { type Express, type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { env } from "./env";
import { ctxOf, hashPassword, loadContext, logIn, requireAdmin, requireAuth, verifyPassword } from "./auth";
import {
  UserError,
  audienceConditions,
  countAudience,
  emailProvider,
  ensureAutomations,
  isSimulated,
  preflight,
  returnRewardFor,
  runAutomation,
  runBirthdayCheck,
  sendCampaign,
  sendToMember,
  smsConfigured,
  visitRewardFor,
  welcomeRewardFor,
} from "./messaging";
import {
  AUTOMATION_TYPES,
  SMS_OPT_OUT_KEYWORDS,
  audienceSchema,
  automationSchema,
  automations,
  campaignSchema,
  campaigns,
  joinSchema,
  leadSchema,
  leads,
  loginSchema,
  memberSchema,
  members,
  messages,
  monthlySales,
  normalizePhone,
  pricingPlans,
  registerSchema,
  restaurantSettingsSchema,
  restaurants,
  rewards,
  smsConsentText,
  staff,
  staffSchema,
  surveyResponses,
  surveySchema,
  users,
  visitSchema,
  visits,
  type Member,
  type Restaurant,
} from "@shared/schema";
import { CALENDAR_ITEMS, LAUNCH_CHECKLIST } from "@shared/content";

type Handler = (req: Request, res: Response) => Promise<unknown>;
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

const idParam = (req: Request, name = "id") => {
  const n = Number(req.params[name]);
  if (!Number.isInteger(n) || n < 1) throw new UserError("Not found.", 404);
  return n;
};

const count = sql<number>`count(*)::int`;

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "restaurant";
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`;
    const [taken] = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, candidate));
    if (!taken) return candidate;
  }
  return `${base}-${Date.now()}`;
}

function publicClub(r: Restaurant) {
  return {
    slug: r.slug,
    name: r.name,
    clubName: r.clubName,
    welcomeReward: r.welcomeReward,
    localAreaLabel: r.localAreaLabel,
    visitorLabel: r.visitorLabel,
    brandColor: r.brandColor,
    isDemo: r.isDemo,
  };
}

function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function findExistingMember(restaurantId: number, email?: string | null, phone?: string | null) {
  const match: SQL[] = [];
  if (email) match.push(eq(members.email, email));
  if (phone) match.push(eq(members.phone, phone));
  if (match.length === 0) return null;
  const [row] = await db
    .select()
    .from(members)
    .where(and(eq(members.restaurantId, restaurantId), or(...match)))
    .limit(1);
  return row ?? null;
}

async function validStaffId(restaurantId: number, staffId?: number): Promise<number | null> {
  if (!staffId) return null;
  const [row] = await db.select({ id: staff.id }).from(staff).where(and(eq(staff.id, staffId), eq(staff.restaurantId, restaurantId)));
  return row?.id ?? null;
}

type CleanMember = z.infer<typeof memberSchema> | z.infer<typeof joinSchema>;

function memberValues(restaurant: Restaurant, v: CleanMember) {
  const now = new Date();
  const phone = v.phone ? normalizePhone(v.phone) : null;
  return {
    firstName: v.firstName,
    lastName: v.lastName ?? null,
    email: v.email ?? null,
    phone,
    birthMonth: v.birthMonth ?? null,
    birthDay: v.birthDay ?? null,
    favoriteDish: v.favoriteDish ?? null,
    diningFrequency: v.diningFrequency ?? null,
    residency: v.residency ?? null,
    heardAbout: v.heardAbout ?? null,
    emailConsent: v.emailConsent,
    emailConsentAt: v.emailConsent ? now : null,
    smsConsent: v.smsConsent,
    smsConsentAt: v.smsConsent ? now : null,
    smsConsentText: v.smsConsent ? smsConsentText(restaurant.name) : null,
    source: v.source ?? null,
  };
}

/** Sign-up spots inside the restaurant. Joining from one of these means the guest is dining with you now. */
const ON_SITE_SOURCES = new Set(["table-tent", "check-presenter", "host-stand", "bar", "takeout-bag"]);

/** Adds a visit, and fires the visit reward the moment a member reaches the goal. */
async function recordVisit(restaurant: Restaurant, member: Member, amountCents: number | null, staffId: number | null) {
  await db.insert(visits).values({ restaurantId: restaurant.id, memberId: member.id, amountCents, staffId });
  const [updated] = await db
    .update(members)
    .set({ visitCount: sql`${members.visitCount} + 1`, lastVisitAt: new Date() })
    .where(eq(members.id, member.id))
    .returning();
  let reward = null;
  if (updated.visitCount === restaurant.visitGoal) {
    reward = await runAutomation(restaurant, updated, "visit_goal", visitRewardFor(restaurant));
  } else if (updated.visitCount === 2) {
    // Three-visit playbook: the second visit earns an offer for the third.
    reward = await runAutomation(restaurant, updated, "return_visit", returnRewardFor(restaurant));
  }
  return { member: updated, reward };
}

function validateTwilioSignature(req: Request): boolean {
  if (!env.twilioToken) return false;
  const signature = req.header("x-twilio-signature") ?? "";
  const params = req.body as Record<string, string>;
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], `${env.baseUrl}${req.originalUrl}`);
  const expected = createHmac("sha1", env.twilioToken).update(data).digest("base64");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function registerRoutes(app: Express) {
  const publicLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { message: "Too many requests. Please try again in a few minutes." } });
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: "Too many attempts. Please try again in 15 minutes." } });

  /* ---------------- Twilio inbound texts (STOP and friends) ---------------- */
  app.post(
    "/api/webhooks/twilio/sms",
    express.urlencoded({ extended: false }),
    h(async (req, res) => {
      if (!validateTwilioSignature(req)) return res.status(403).send("Invalid signature");
      const from = normalizePhone(String(req.body.From ?? ""));
      const text = String(req.body.Body ?? "").trim().toUpperCase().replace(/\s+/g, " ");
      if (from && SMS_OPT_OUT_KEYWORDS.includes(text)) {
        await db.update(members).set({ smsConsent: false }).where(eq(members.phone, from));
      }
      res.type("text/xml").send("<Response></Response>");
    }),
  );

  /* ------- Scheduled jobs on hosts without an always-on server (Vercel Cron) ------- */
  app.get(
    "/api/cron/:job",
    h(async (req, res) => {
      const given = Buffer.from(req.header("authorization") ?? "");
      const expected = Buffer.from(`Bearer ${env.cronSecret}`);
      if (!env.cronSecret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
        return res.status(401).json({ message: "Not allowed." });
      }
      if (req.params.job === "campaigns") return res.json({ sent: await sendDueCampaigns() });
      if (req.params.job === "birthdays") return res.json({ sent: await sendBirthdayOffers() });
      res.status(404).json({ message: "Unknown job." });
    }),
  );

  // Everything below is JSON. Requiring a JSON content type on writes also blocks cross-site form posts.
  app.use("/api", (req, res, next) => {
    if (["POST", "PUT", "PATCH"].includes(req.method) && !req.is("application/json")) {
      return res.status(415).json({ message: "Send JSON." });
    }
    next();
  });

  /* ------------------------------ Public ------------------------------ */

  app.get("/api/plans", h(async (_req, res) => {
    res.json(await db.select().from(pricingPlans).orderBy(asc(pricingPlans.sortOrder)));
  }));

  app.get("/api/config", (_req, res) => {
    res.json({ demoEnabled: env.enableDemo });
  });

  app.post("/api/leads", publicLimiter, h(async (req, res) => {
    const v = leadSchema.parse(req.body);
    await db.insert(leads).values({ email: v.email, name: v.name ?? null, restaurantName: v.restaurantName ?? null });
    res.json({ ok: true });
  }));

  app.get("/api/public/club/:slug", h(async (req, res) => {
    const [r] = await db.select().from(restaurants).where(eq(restaurants.slug, String(req.params.slug)));
    if (!r) throw new UserError("We could not find that club.", 404);
    res.json(publicClub(r));
  }));

  app.post("/api/public/club/:slug/join", publicLimiter, h(async (req, res) => {
    const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.slug, String(req.params.slug)));
    if (!restaurant) throw new UserError("We could not find that club.", 404);
    const v = joinSchema.parse(req.body);
    if (v.website) return res.json({ alreadyMember: false, reward: null }); // bot trap
    const values = memberValues(restaurant, v);
    const existing = await findExistingMember(restaurant.id, values.email, values.phone);

    if (existing) {
      // Fill in blanks and add new permissions. Never overwrite what the guest gave before.
      await db
        .update(members)
        .set({
          lastName: existing.lastName ?? values.lastName,
          email: existing.email ?? values.email,
          phone: existing.phone ?? values.phone,
          birthMonth: existing.birthMonth ?? values.birthMonth,
          birthDay: existing.birthDay ?? values.birthDay,
          favoriteDish: existing.favoriteDish ?? values.favoriteDish,
          diningFrequency: existing.diningFrequency ?? values.diningFrequency,
          residency: existing.residency ?? values.residency,
          ...(values.emailConsent && !existing.emailConsent && (existing.email ?? values.email)
            ? { emailConsent: true, emailConsentAt: new Date() }
            : {}),
          ...(values.smsConsent && !existing.smsConsent && (existing.phone ?? values.phone)
            ? { smsConsent: true, smsConsentAt: new Date(), smsConsentText: values.smsConsentText }
            : {}),
        })
        .where(eq(members.id, existing.id));
      return res.json({ alreadyMember: true, reward: null });
    }

    const staffId = await validStaffId(restaurant.id, v.staffId);
    const [created] = await db
      .insert(members)
      .values({ ...values, restaurantId: restaurant.id, entryMethod: "qr", staffId })
      .returning();
    // A guest who scans the code at the table is on visit one.
    const member = values.source && ON_SITE_SOURCES.has(values.source) ? (await recordVisit(restaurant, created, null, staffId)).member : created;
    const reward = await runAutomation(restaurant, member, "welcome", welcomeRewardFor(restaurant));
    res.json({ alreadyMember: false, reward: { description: reward.description, code: reward.code, expiresAt: reward.expiresAt } });
  }));

  // Looks up a message by its private link token and records the click.
  async function messageByToken(token: string) {
    const [row] = await db
      .select({ message: messages, member: members, restaurant: restaurants })
      .from(messages)
      .innerJoin(members, eq(messages.memberId, members.id))
      .innerJoin(restaurants, eq(messages.restaurantId, restaurants.id))
      .where(eq(messages.token, token));
    if (!row) throw new UserError("This link is no longer valid.", 404);
    return row;
  }
  async function markClicked(messageId: number) {
    await db.update(messages).set({ clickedAt: new Date() }).where(and(eq(messages.id, messageId), isNull(messages.clickedAt)));
  }

  app.get("/api/public/offer/:token", h(async (req, res) => {
    const { message, member, restaurant } = await messageByToken(String(req.params.token));
    await markClicked(message.id);
    const [reward] = message.rewardId ? await db.select().from(rewards).where(eq(rewards.id, message.rewardId)) : [];
    res.json({
      club: publicClub(restaurant),
      firstName: member.firstName,
      reward: reward
        ? { description: reward.description, code: reward.code, expiresAt: reward.expiresAt, redeemedAt: reward.redeemedAt }
        : null,
    });
  }));

  app.get("/api/public/survey/:token", h(async (req, res) => {
    const { message, member, restaurant } = await messageByToken(String(req.params.token));
    await markClicked(message.id);
    res.json({ club: publicClub(restaurant), firstName: member.firstName });
  }));

  app.post("/api/public/survey/:token", publicLimiter, h(async (req, res) => {
    const { member, restaurant } = await messageByToken(String(req.params.token));
    const v = surveySchema.parse(req.body);
    await db.insert(surveyResponses).values({ restaurantId: restaurant.id, memberId: member.id, rating: v.rating, comment: v.comment ?? null });
    // Every guest sees the review link, whatever they rated. No review gating.
    res.json({ ok: true, reviewUrl: restaurant.googleReviewUrl });
  }));

  app.get("/api/r/:token", h(async (req, res) => {
    const { message, restaurant } = await messageByToken(String(req.params.token));
    await markClicked(message.id);
    if (!restaurant.googleReviewUrl || !/^https:\/\//i.test(restaurant.googleReviewUrl)) return res.redirect("/");
    res.redirect(restaurant.googleReviewUrl);
  }));

  app.get("/api/public/unsubscribe/:token", h(async (req, res) => {
    const { member, restaurant } = await messageByToken(String(req.params.token));
    res.json({ club: publicClub(restaurant), subscribed: member.emailConsent });
  }));

  app.post("/api/public/unsubscribe/:token", publicLimiter, h(async (req, res) => {
    const { member } = await messageByToken(String(req.params.token));
    await db.update(members).set({ emailConsent: false }).where(eq(members.id, member.id));
    res.json({ ok: true });
  }));

  /* ------------------------------- Auth ------------------------------- */

  app.get("/api/auth/me", h(async (req, res) => {
    const ctx = await loadContext(req);
    if (!ctx) return res.json(null);
    const { passwordHash: _omit, ...user } = ctx.user;
    res.json({ user, restaurant: ctx.restaurant });
  }));

  app.post("/api/auth/register", authLimiter, h(async (req, res) => {
    const v = registerSchema.parse(req.body);
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.email));
    if (taken || (env.adminEmail && v.email === env.adminEmail)) {
      throw new UserError("An account with that email already exists. Try logging in.", 409);
    }
    const plansList = await db.select().from(pricingPlans).orderBy(asc(pricingPlans.sortOrder));
    const plan = plansList.find((p) => p.slug === v.planSlug) ?? plansList[0];
    const [restaurant] = await db
      .insert(restaurants)
      .values({
        name: v.restaurantName,
        slug: await uniqueSlug(v.restaurantName),
        planId: plan?.id,
        trialEndsAt: new Date(Date.now() + 14 * 86_400_000),
        senderName: v.restaurantName,
        replyToEmail: v.email,
      })
      .returning();
    await ensureAutomations(restaurant.id);
    const [user] = await db
      .insert(users)
      .values({ email: v.email, name: v.name, passwordHash: await hashPassword(v.password), restaurantId: restaurant.id })
      .returning();
    await logIn(req, user.id);
    res.json({ ok: true });
  }));

  app.post("/api/auth/login", authLimiter, h(async (req, res) => {
    const v = loginSchema.parse(req.body);
    const [user] = await db.select().from(users).where(eq(users.email, v.email));
    if (!user || !(await verifyPassword(v.password, user.passwordHash))) {
      throw new UserError("That email and password do not match.", 401);
    }
    await logIn(req, user.id);
    res.json({ ok: true });
  }));

  app.post("/api/auth/demo", authLimiter, h(async (req, res) => {
    if (!env.enableDemo) throw new UserError("The demo is turned off.", 404);
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(restaurants, eq(users.restaurantId, restaurants.id))
      .where(eq(restaurants.isDemo, true))
      .limit(1);
    if (!row) throw new UserError("The demo is not set up.", 404);
    await logIn(req, row.id);
    res.json({ ok: true });
  }));

  app.post("/api/auth/logout", h(async (req, res) => {
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
    res.clearCookie("tmc.sid");
    res.json({ ok: true });
  }));

  /* ------------------------ Signed-in restaurant ------------------------ */

  const api = express.Router();
  api.use(requireAuth);
  app.use("/api", api);

  api.patch("/restaurant", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const v = restaurantSettingsSchema.parse(req.body);
    const { welcomeRewardCost, returnRewardCost, ...rest } = v;
    const [updated] = await db
      .update(restaurants)
      .set({
        ...rest,
        welcomeRewardCostCents: welcomeRewardCost === undefined ? null : Math.round(welcomeRewardCost * 100),
        returnRewardCostCents: returnRewardCost === undefined ? null : Math.round(returnRewardCost * 100),
        senderName: v.senderName ?? null,
        replyToEmail: v.replyToEmail ?? null,
        postalAddress: v.postalAddress ?? null,
        googleReviewUrl: v.googleReviewUrl ?? null,
      })
      .where(eq(restaurants.id, restaurant.id))
      .returning();
    res.json(updated);
  }));

  api.put("/restaurant/checklist", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const valid = new Set(LAUNCH_CHECKLIST.map((i) => i.id));
    const done = z.array(z.string()).parse(req.body.done).filter((id) => valid.has(id));
    await db.update(restaurants).set({ checklist: done }).where(eq(restaurants.id, restaurant.id));
    res.json({ done });
  }));

  api.get("/dashboard", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    const rid = restaurant.id;
    const since30 = new Date(Date.now() - 30 * 86_400_000);
    const month = new Date().toISOString().slice(0, 7);

    const [totals] = await db
      .select({
        total: count,
        thisWeek: sql<number>`count(*) filter (where ${members.createdAt} >= date_trunc('week', now()))::int`,
        emailable: sql<number>`count(*) filter (where ${members.emailConsent} and ${members.email} is not null)::int`,
        textable: sql<number>`count(*) filter (where ${members.smsConsent} and ${members.phone} is not null)::int`,
      })
      .from(members)
      .where(eq(members.restaurantId, rid));

    const weekly = await db.execute<{ week: string; n: number }>(sql`
      select to_char(w.week, 'YYYY-MM-DD') as week, count(m.id)::int as n
      from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') as w(week)
      left join ${members} m on m.restaurant_id = ${rid} and date_trunc('week', m.created_at) = w.week
      group by w.week order by w.week`);

    const clickRows = await db
      .select({
        channel: messages.channel,
        automated: sql<boolean>`${messages.automationType} is not null`,
        delivered: count,
        clicked: sql<number>`count(${messages.clickedAt})::int`,
      })
      .from(messages)
      .where(and(eq(messages.restaurantId, rid), gte(messages.createdAt, since30), inArray(messages.status, ["sent", "simulated"])))
      .groupBy(messages.channel, sql`${messages.automationType} is not null`);

    const [rewardStats] = await db
      .select({
        issued: sql<number>`count(*) filter (where ${rewards.issuedAt} >= ${since30})::int`,
        redeemed: sql<number>`count(*) filter (where ${rewards.redeemedAt} >= ${since30})::int`,
      })
      .from(rewards)
      .where(eq(rewards.restaurantId, rid));

    const [revenue] = await db
      .select({ cents: sql<number>`coalesce(sum(${visits.amountCents}), 0)::int`, visitCount: count })
      .from(visits)
      .where(and(eq(visits.restaurantId, rid), gte(visits.visitedAt, sql`date_trunc('month', now())`)));
    const [sales] = await db.select().from(monthlySales).where(and(eq(monthlySales.restaurantId, rid), eq(monthlySales.month, month)));

    const funnel = await db
      .select({ visits: sql<number>`least(${members.visitCount}, ${restaurant.visitGoal})::int`, n: count })
      .from(members)
      .where(eq(members.restaurantId, rid))
      .groupBy(sql`1`);

    const sources = await db
      .select({ source: sql<string>`coalesce(${members.source}, 'other')`, n: count })
      .from(members)
      .where(and(eq(members.restaurantId, rid), gte(members.createdAt, since30)))
      .groupBy(sql`coalesce(${members.source}, 'other')`)
      .orderBy(desc(count));

    const recentCampaigns = await db
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.restaurantId, rid), isNull(campaigns.calendarKey)))
      .orderBy(desc(campaigns.createdAt))
      .limit(5);

    res.json({
      members: totals,
      weeklySignups: weekly.rows,
      weeklyGoal: restaurant.weeklySignupGoal,
      clicks: clickRows,
      rewards: rewardStats,
      revenue: { month, memberCents: revenue.cents, memberVisits: revenue.visitCount, totalCents: sales?.totalCents ?? null },
      funnel,
      visitGoal: restaurant.visitGoal,
      sources,
      recentCampaigns,
      checklist: restaurant.checklist,
      integrations: { emailLive: !isSimulated(restaurant, "email"), smsLive: !isSimulated(restaurant, "sms") },
    });
  }));

  api.put("/sales/:month", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(req.params.month);
    const total = z.coerce.number().min(0).max(20_000_000).parse(req.body.total);
    const totalCents = Math.round(total * 100);
    await db
      .insert(monthlySales)
      .values({ restaurantId: restaurant.id, month, totalCents })
      .onConflictDoUpdate({ target: [monthlySales.restaurantId, monthlySales.month], set: { totalCents } });
    res.json({ ok: true });
  }));

  /* ------------------------------ Members ------------------------------ */

  function memberFilters(restaurant: Restaurant, q: Request["query"]): SQL[] {
    const c: SQL[] = [eq(members.restaurantId, restaurant.id)];
    const text = typeof q.q === "string" ? q.q.trim() : "";
    if (text) {
      const like = `%${text.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
      const digits = text.replace(/\D/g, "");
      const any: SQL[] = [
        ilike(members.firstName, like),
        ilike(members.lastName, like),
        ilike(sql`${members.firstName} || ' ' || coalesce(${members.lastName}, '')`, like),
        ilike(members.email, like),
        ilike(members.favoriteDish, like),
      ];
      if (digits.length >= 3) any.push(ilike(members.phone, `%${digits}%`));
      c.push(or(...any)!);
    }
    if (q.residency === "local" || q.residency === "visitor") c.push(eq(members.residency, q.residency));
    if (q.stage === "new") c.push(lte(members.visitCount, 1));
    if (q.stage === "almost") c.push(eq(members.visitCount, restaurant.visitGoal - 1));
    if (q.stage === "regulars") c.push(gte(members.visitCount, restaurant.visitGoal));
    if (q.consent === "email") c.push(eq(members.emailConsent, true));
    if (q.consent === "sms") c.push(eq(members.smsConsent, true));
    if (q.consent === "none") c.push(eq(members.emailConsent, false), eq(members.smsConsent, false));
    return c;
  }

  api.get("/members", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const where = and(...memberFilters(restaurant, req.query));
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = 25;
    const [{ total }] = await db.select({ total: count }).from(members).where(where);
    const items = await db
      .select()
      .from(members)
      .where(where)
      .orderBy(desc(members.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    res.json({ items, total, page, pageSize });
  }));

  api.get("/members/export.csv", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    const rows = await db.select().from(members).where(eq(members.restaurantId, restaurant.id)).orderBy(asc(members.createdAt));
    const header = ["first_name", "last_name", "email", "mobile", "birthday", "favorite_dish", "dining_frequency", "home", "heard_about", "email_permission", "text_permission", "visits", "last_visit", "source", "joined"];
    const lines = rows.map((m) =>
      [
        // Shown as 775-555-0123 so a spreadsheet does not read the leading + as a formula.
        m.firstName, m.lastName, m.email, m.phone ? m.phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3") : "",
        m.birthMonth && m.birthDay ? `${m.birthMonth}/${m.birthDay}` : "",
        m.favoriteDish, m.diningFrequency, m.residency, m.heardAbout,
        m.emailConsent ? "yes" : "no", m.smsConsent ? "yes" : "no",
        m.visitCount, m.lastVisitAt?.toISOString().slice(0, 10) ?? "", m.source, m.createdAt.toISOString().slice(0, 10),
      ].map(csvCell).join(","),
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${restaurant.slug}-members.csv"`);
    res.send([header.join(","), ...lines].join("\n"));
  }));

  api.post("/members", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const v = memberSchema.parse(req.body);
    const values = memberValues(restaurant, v);
    if (await findExistingMember(restaurant.id, values.email, values.phone)) {
      throw new UserError("A member with that email or mobile number already exists.", 409);
    }
    const staffId = await validStaffId(restaurant.id, v.staffId);
    const [created] = await db
      .insert(members)
      .values({ ...values, restaurantId: restaurant.id, entryMethod: v.entryMethod, staffId, notes: v.notes ?? null })
      .returning();
    // A paper card was filled in at the restaurant, so it counts as visit one.
    const member = v.entryMethod === "paper" ? (await recordVisit(restaurant, created, null, staffId)).member : created;
    const reward = await runAutomation(restaurant, member, "welcome", welcomeRewardFor(restaurant));
    res.json({ member, reward });
  }));

  api.post("/members/import", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const body = z
      .object({
        rows: z.array(z.record(z.unknown())).min(1, "The file has no rows.").max(5000, "Import up to 5,000 rows at a time."),
        emailPermission: z.boolean(),
        smsPermission: z.boolean(),
      })
      .parse(req.body);

    const [{ total }] = await db.select({ total: count }).from(members).where(eq(members.restaurantId, restaurant.id));
    const [plan] = restaurant.planId ? await db.select().from(pricingPlans).where(eq(pricingPlans.id, restaurant.planId)) : [];
    let room = plan ? plan.maxContacts - total : Number.MAX_SAFE_INTEGER;

    let added = 0;
    let duplicates = 0;
    const problems: string[] = [];
    for (const [index, raw] of body.rows.entries()) {
      const parsed = memberSchema.safeParse({
        ...raw,
        emailConsent: body.emailPermission && Boolean(raw.email),
        smsConsent: body.smsPermission && Boolean(raw.phone),
        entryMethod: "import",
      });
      if (!parsed.success) {
        if (problems.length < 10) problems.push(`Row ${index + 2}: ${parsed.error.issues[0]?.message ?? "could not be read"}`);
        continue;
      }
      const values = memberValues(restaurant, parsed.data);
      if (await findExistingMember(restaurant.id, values.email, values.phone)) {
        duplicates++;
        continue;
      }
      if (room <= 0) {
        problems.push(`Your plan's contact limit was reached at row ${index + 2}. Upgrade to add more.`);
        break;
      }
      // Imported guests joined before, so no welcome reward is sent.
      await db.insert(members).values({ ...values, restaurantId: restaurant.id, entryMethod: "import", source: "import" });
      added++;
      room--;
    }
    res.json({ added, duplicates, skipped: body.rows.length - added - duplicates, problems });
  }));

  async function ownMember(restaurantId: number, id: number) {
    const [member] = await db.select().from(members).where(and(eq(members.id, id), eq(members.restaurantId, restaurantId)));
    if (!member) throw new UserError("Member not found.", 404);
    return member;
  }

  api.get("/members/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const member = await ownMember(restaurant.id, idParam(req));
    const [memberVisits, memberRewards, memberMessages] = await Promise.all([
      db.select().from(visits).where(eq(visits.memberId, member.id)).orderBy(desc(visits.visitedAt)).limit(20),
      db.select().from(rewards).where(eq(rewards.memberId, member.id)).orderBy(desc(rewards.issuedAt)).limit(20),
      db
        .select({ id: messages.id, channel: messages.channel, subject: messages.subject, status: messages.status, createdAt: messages.createdAt, clickedAt: messages.clickedAt, automationType: messages.automationType })
        .from(messages)
        .where(eq(messages.memberId, member.id))
        .orderBy(desc(messages.createdAt))
        .limit(20),
    ]);
    res.json({ member, visits: memberVisits, rewards: memberRewards, messages: memberMessages });
  }));

  api.patch("/members/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const existing = await ownMember(restaurant.id, idParam(req));
    const v = memberSchema.parse(req.body);
    const values = memberValues(restaurant, v);
    const clash = await findExistingMember(restaurant.id, values.email, values.phone);
    if (clash && clash.id !== existing.id) throw new UserError("Another member already has that email or mobile number.", 409);
    const [updated] = await db
      .update(members)
      .set({
        ...values,
        // Keep the original consent date and wording unless permission is newly given.
        emailConsentAt: values.emailConsent ? existing.emailConsentAt ?? values.emailConsentAt : null,
        smsConsentAt: values.smsConsent ? existing.smsConsentAt ?? values.smsConsentAt : null,
        smsConsentText: values.smsConsent ? existing.smsConsentText ?? values.smsConsentText : null,
        source: existing.source,
        notes: v.notes ?? null,
      })
      .where(eq(members.id, existing.id))
      .returning();
    res.json(updated);
  }));

  api.delete("/members/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const member = await ownMember(restaurant.id, idParam(req));
    await db.delete(members).where(eq(members.id, member.id));
    res.json({ ok: true });
  }));

  api.post("/members/:id/visits", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const member = await ownMember(restaurant.id, idParam(req));
    const v = visitSchema.extend({ force: z.boolean().optional() }).parse(req.body);
    if (!v.force && member.lastVisitAt && Date.now() - member.lastVisitAt.getTime() < 3 * 3_600_000) {
      return res.status(409).json({ message: "A visit was already logged for this guest in the last 3 hours.", code: "recent_visit" });
    }
    const staffId = await validStaffId(restaurant.id, v.staffId);
    const result = await recordVisit(restaurant, member, v.amount !== undefined ? Math.round(v.amount * 100) : null, staffId);
    res.json(result);
  }));

  /* ------------------------------ Rewards ------------------------------ */

  api.get("/rewards", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const c: SQL[] = [eq(rewards.restaurantId, restaurant.id)];
    if (req.query.status === "open") c.push(isNull(rewards.redeemedAt), or(isNull(rewards.expiresAt), gte(rewards.expiresAt, new Date()))!);
    if (req.query.status === "redeemed") c.push(isNotNull(rewards.redeemedAt));
    if (typeof req.query.code === "string" && req.query.code.trim()) {
      c.push(eq(rewards.code, req.query.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "")));
    }
    const items = await db
      .select({ reward: rewards, firstName: members.firstName, lastName: members.lastName })
      .from(rewards)
      .innerJoin(members, eq(rewards.memberId, members.id))
      .where(and(...c))
      .orderBy(desc(rewards.issuedAt))
      .limit(100);
    const summary = await db
      .select({
        type: rewards.type,
        issued: count,
        redeemed: sql<number>`count(${rewards.redeemedAt})::int`,
      })
      .from(rewards)
      .where(eq(rewards.restaurantId, restaurant.id))
      .groupBy(rewards.type);
    res.json({ items, summary });
  }));

  api.post("/rewards/:id/redeem", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const [reward] = await db.select().from(rewards).where(and(eq(rewards.id, idParam(req)), eq(rewards.restaurantId, restaurant.id)));
    if (!reward) throw new UserError("Reward not found.", 404);
    if (reward.redeemedAt) throw new UserError("This reward was already used.", 409);
    if (reward.expiresAt && reward.expiresAt < new Date()) throw new UserError("This reward has expired.", 409);
    const [updated] = await db.update(rewards).set({ redeemedAt: new Date() }).where(and(eq(rewards.id, reward.id), isNull(rewards.redeemedAt))).returning();
    if (!updated) throw new UserError("This reward was already used.", 409);
    res.json(updated);
  }));

  /* ------------------------------- Team ------------------------------- */

  api.get("/staff", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    const list = await db.select().from(staff).where(eq(staff.restaurantId, restaurant.id)).orderBy(asc(staff.name));
    const signups = await db
      .select({
        staffId: members.staffId,
        week: sql<number>`count(*) filter (where ${members.createdAt} >= date_trunc('week', now()))::int`,
        allTime: count,
      })
      .from(members)
      .where(eq(members.restaurantId, restaurant.id))
      .groupBy(members.staffId);
    const byId = new Map(signups.map((s) => [s.staffId, s]));
    const unassigned = byId.get(null);
    res.json({
      staff: list.map((s) => ({ ...s, weekSignups: byId.get(s.id)?.week ?? 0, allTimeSignups: byId.get(s.id)?.allTime ?? 0 })),
      weekTotal: signups.reduce((sum, s) => sum + s.week, 0),
      weekUnassigned: unassigned?.week ?? 0,
      weeklyGoal: restaurant.weeklySignupGoal,
    });
  }));

  api.post("/staff", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const v = staffSchema.parse(req.body);
    const [row] = await db.insert(staff).values({ restaurantId: restaurant.id, name: v.name, role: v.role ?? null, active: v.active }).returning();
    res.json(row);
  }));

  api.patch("/staff/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const v = staffSchema.parse(req.body);
    const [row] = await db
      .update(staff)
      .set({ name: v.name, role: v.role ?? null, active: v.active })
      .where(and(eq(staff.id, idParam(req)), eq(staff.restaurantId, restaurant.id)))
      .returning();
    if (!row) throw new UserError("Team member not found.", 404);
    res.json(row);
  }));

  api.delete("/staff/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    await db.delete(staff).where(and(eq(staff.id, idParam(req)), eq(staff.restaurantId, restaurant.id)));
    res.json({ ok: true });
  }));

  /* ----------------------------- Campaigns ----------------------------- */

  async function ownCampaign(restaurantId: number, id: number) {
    const [campaign] = await db.select().from(campaigns).where(and(eq(campaigns.id, id), eq(campaigns.restaurantId, restaurantId)));
    if (!campaign) throw new UserError("Campaign not found.", 404);
    return campaign;
  }

  api.get("/campaigns", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    const list = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.restaurantId, restaurant.id))
      .orderBy(asc(campaigns.calendarMonth), asc(campaigns.calendarWeek), desc(campaigns.createdAt));
    const stats = await db
      .select({
        campaignId: messages.campaignId,
        delivered: sql<number>`count(*) filter (where ${messages.status} in ('sent', 'simulated'))::int`,
        failed: sql<number>`count(*) filter (where ${messages.status} = 'failed')::int`,
        clicked: sql<number>`count(${messages.clickedAt})::int`,
      })
      .from(messages)
      .where(and(eq(messages.restaurantId, restaurant.id), isNotNull(messages.campaignId)))
      .groupBy(messages.campaignId);
    const redeemed = await db
      .select({ campaignId: rewards.campaignId, n: sql<number>`count(${rewards.redeemedAt})::int` })
      .from(rewards)
      .where(and(eq(rewards.restaurantId, restaurant.id), isNotNull(rewards.campaignId)))
      .groupBy(rewards.campaignId);
    const statMap = new Map(stats.map((s) => [s.campaignId, s]));
    const redeemMap = new Map(redeemed.map((r) => [r.campaignId, r.n]));
    res.json(
      list.map((c) => ({
        ...c,
        delivered: statMap.get(c.id)?.delivered ?? 0,
        failed: statMap.get(c.id)?.failed ?? 0,
        clicked: statMap.get(c.id)?.clicked ?? 0,
        redeemed: redeemMap.get(c.id) ?? 0,
      })),
    );
  }));

  api.post("/audience/count", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const v = z.object({ audience: audienceSchema, channel: z.enum(["email", "sms", "social"]) }).parse(req.body);
    const channel = v.channel === "social" ? undefined : v.channel;
    res.json({
      matching: await countAudience(restaurant.id, v.audience),
      reachable: channel ? await countAudience(restaurant.id, v.audience, channel) : 0,
    });
  }));

  api.post("/campaigns", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const v = campaignSchema.parse(req.body);
    const [row] = await db
      .insert(campaigns)
      .values({
        restaurantId: restaurant.id,
        name: v.name,
        channel: v.channel,
        subject: v.subject ?? null,
        body: v.body,
        audience: v.audience,
        offerText: v.offerText ?? null,
        offerValidDays: v.offerValidDays,
        scheduledAt: v.scheduledAt ? new Date(v.scheduledAt) : null,
      })
      .returning();
    res.json(row);
  }));

  api.patch("/campaigns/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const campaign = await ownCampaign(restaurant.id, idParam(req));
    if (campaign.status === "sent") throw new UserError("Sent campaigns cannot be edited.", 409);
    const v = campaignSchema.parse(req.body);
    const [row] = await db
      .update(campaigns)
      .set({
        name: v.name,
        channel: v.channel,
        subject: v.subject ?? null,
        body: v.body,
        audience: v.audience,
        offerText: v.offerText ?? null,
        offerValidDays: v.offerValidDays,
        scheduledAt: v.scheduledAt ? new Date(v.scheduledAt) : null,
        status: "draft",
        failureReason: null,
      })
      .where(eq(campaigns.id, campaign.id))
      .returning();
    res.json(row);
  }));

  api.delete("/campaigns/:id", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const campaign = await ownCampaign(restaurant.id, idParam(req));
    await db.delete(campaigns).where(eq(campaigns.id, campaign.id));
    res.json({ ok: true });
  }));

  api.post("/campaigns/:id/send", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const campaign = await ownCampaign(restaurant.id, idParam(req));
    if (campaign.status === "sent") throw new UserError("This campaign has already been sent.", 409);
    res.json(await sendCampaign(restaurant, campaign));
  }));

  api.post("/campaigns/:id/schedule", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const campaign = await ownCampaign(restaurant.id, idParam(req));
    if (campaign.status === "sent") throw new UserError("This campaign has already been sent.", 409);
    const when = new Date(z.string().datetime({ offset: true }).parse(req.body.scheduledAt));
    if (when.getTime() < Date.now() + 60_000) throw new UserError("Pick a time in the future.");
    preflight(restaurant, campaign);
    const [row] = await db.update(campaigns).set({ status: "scheduled", scheduledAt: when, failureReason: null }).where(eq(campaigns.id, campaign.id)).returning();
    res.json(row);
  }));

  api.post("/campaigns/:id/unschedule", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const campaign = await ownCampaign(restaurant.id, idParam(req));
    if (campaign.status !== "scheduled") throw new UserError("This campaign is not scheduled.", 409);
    const [row] = await db.update(campaigns).set({ status: "draft" }).where(eq(campaigns.id, campaign.id)).returning();
    res.json(row);
  }));

  api.post("/campaigns/:id/posted", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const campaign = await ownCampaign(restaurant.id, idParam(req));
    if (campaign.channel !== "social") throw new UserError("Only social posts can be marked as posted.");
    const posted = z.boolean().parse(req.body.posted);
    const [row] = await db
      .update(campaigns)
      .set({ status: posted ? "sent" : "draft", sentAt: posted ? new Date() : null })
      .where(eq(campaigns.id, campaign.id))
      .returning();
    res.json(row);
  }));

  api.post("/calendar/load", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const start = new Date(`${z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date").parse(req.body.startDate)}T10:00:00`);
    if (Number.isNaN(start.getTime())) throw new UserError("Pick a start date.");
    const existing = await db
      .select({ key: campaigns.calendarKey })
      .from(campaigns)
      .where(and(eq(campaigns.restaurantId, restaurant.id), isNotNull(campaigns.calendarKey)));
    const have = new Set(existing.map((e) => e.key));
    const fresh = CALENDAR_ITEMS.filter((item) => !have.has(item.key));
    if (fresh.length > 0) {
      await db.insert(campaigns).values(
        fresh.map((item) => ({
          restaurantId: restaurant.id,
          name: item.name,
          channel: item.channel,
          subject: item.subject ?? null,
          body: item.body,
          offerText: item.offerText ?? null,
          audience: item.audience === "almost" ? { visitsMin: restaurant.visitGoal - 1, visitsMax: restaurant.visitGoal - 1 } : {},
          scheduledAt: new Date(start.getTime() + ((item.month - 1) * 4 + (item.week - 1)) * 7 * 86_400_000),
          calendarKey: item.key,
          calendarMonth: item.month,
          calendarWeek: item.week,
        })),
      );
    }
    res.json({ added: fresh.length });
  }));

  /* ---------------------------- Automations ---------------------------- */

  api.get("/automations", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    await ensureAutomations(restaurant.id);
    const rows = await db.select().from(automations).where(eq(automations.restaurantId, restaurant.id));
    const order: readonly string[] = AUTOMATION_TYPES;
    const list = rows.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    const stats = await db
      .select({
        type: messages.automationType,
        delivered: sql<number>`count(*) filter (where ${messages.status} in ('sent', 'simulated'))::int`,
        clicked: sql<number>`count(${messages.clickedAt})::int`,
      })
      .from(messages)
      .where(and(eq(messages.restaurantId, restaurant.id), isNotNull(messages.automationType)))
      .groupBy(messages.automationType);
    const map = new Map(stats.map((s) => [s.type, s]));
    res.json(list.map((a) => ({ ...a, delivered: map.get(a.type)?.delivered ?? 0, clicked: map.get(a.type)?.clicked ?? 0 })));
  }));

  api.patch("/automations/:type", h(async (req, res) => {
    const { restaurant } = ctxOf(res);
    const type = z.enum(AUTOMATION_TYPES).parse(req.params.type);
    const v = automationSchema.parse(req.body);
    const [row] = await db.update(automations).set(v).where(and(eq(automations.restaurantId, restaurant.id), eq(automations.type, type))).returning();
    if (!row) throw new UserError("Automation not found.", 404);
    res.json(row);
  }));

  api.post("/automations/birthday/run", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    res.json({ sent: await runBirthdayCheck(restaurant) });
  }));

  /* ------------------------------ Feedback ------------------------------ */

  api.get("/feedback", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    const [summary] = await db
      .select({ n: count, average: sql<number | null>`round(avg(${surveyResponses.rating}), 2)::float` })
      .from(surveyResponses)
      .where(eq(surveyResponses.restaurantId, restaurant.id));
    const distribution = await db
      .select({ rating: surveyResponses.rating, n: count })
      .from(surveyResponses)
      .where(eq(surveyResponses.restaurantId, restaurant.id))
      .groupBy(surveyResponses.rating);
    const responses = await db
      .select({ response: surveyResponses, firstName: members.firstName, lastName: members.lastName })
      .from(surveyResponses)
      .leftJoin(members, eq(surveyResponses.memberId, members.id))
      .where(eq(surveyResponses.restaurantId, restaurant.id))
      .orderBy(desc(surveyResponses.createdAt))
      .limit(100);
    res.json({ count: summary.n, average: summary.average, distribution, responses, reviewUrl: restaurant.googleReviewUrl });
  }));

  /* ---------------------------- Integrations ---------------------------- */

  api.get("/integrations", h(async (_req, res) => {
    const { restaurant } = ctxOf(res);
    res.json({
      demo: restaurant.isDemo,
      email: { provider: emailProvider(), live: !isSimulated(restaurant, "email") },
      sms: { configured: smsConfigured(), live: !isSimulated(restaurant, "sms"), webhookUrl: `${env.baseUrl}/api/webhooks/twilio/sms` },
      postalAddressSet: Boolean(restaurant.postalAddress),
    });
  }));

  api.post("/integrations/test", h(async (req, res) => {
    const { restaurant, user } = ctxOf(res);
    const v = z.object({ channel: z.enum(["email", "sms"]), phone: z.string().optional() }).parse(req.body);
    if (isSimulated(restaurant, v.channel)) {
      throw new UserError(restaurant.isDemo ? "The demo restaurant never sends real messages." : "This channel is not connected yet, so there is nothing to test.");
    }
    const phone = v.channel === "sms" ? normalizePhone(v.phone ?? "") : null;
    if (v.channel === "sms" && !phone) throw new UserError("Enter your own 10-digit mobile number.");
    // A stand-in member that is never saved. The test goes only to the signed-in owner.
    const [temp] = await db
      .insert(members)
      .values({
        restaurantId: restaurant.id,
        firstName: user.name.split(" ")[0] || "there",
        email: v.channel === "email" ? user.email : null,
        phone,
        emailConsent: v.channel === "email",
        smsConsent: v.channel === "sms",
        entryMethod: "manual",
        source: "test",
      })
      .returning();
    try {
      const message = await sendToMember({
        restaurant,
        member: temp,
        channel: v.channel,
        subject: `Test from ${restaurant.clubName}`,
        body: `Hi {{first_name}}, this is a test message from {{restaurant}}. Your messages are connected.`,
      });
      if (!message || message.status === "failed") throw new UserError(message?.error ?? "The test could not be sent.");
      res.json({ ok: true, to: message.toAddress });
    } finally {
      await db.delete(members).where(eq(members.id, temp.id));
    }
  }));

  /* ------------------------------- Admin ------------------------------- */

  api.get("/admin/overview", requireAdmin, h(async (_req, res) => {
    const list = await db
      .select({
        id: restaurants.id,
        name: restaurants.name,
        slug: restaurants.slug,
        isDemo: restaurants.isDemo,
        createdAt: restaurants.createdAt,
        trialEndsAt: restaurants.trialEndsAt,
        plan: pricingPlans.name,
        members: sql<number>`(select count(*)::int from ${members} where ${members.restaurantId} = ${restaurants.id})`,
        messages: sql<number>`(select count(*)::int from ${messages} where ${messages.restaurantId} = ${restaurants.id})`,
        owner: sql<string | null>`(select min(${users.email}) from ${users} where ${users.restaurantId} = ${restaurants.id})`,
      })
      .from(restaurants)
      .leftJoin(pricingPlans, eq(restaurants.planId, pricingPlans.id))
      .orderBy(desc(restaurants.createdAt));
    const leadList = await db.select().from(leads).orderBy(desc(leads.createdAt)).limit(200);
    res.json({ restaurants: list, leads: leadList });
  }));

  app.use("/api", (_req, res) => res.status(404).json({ message: "Not found." }));

  // Friendly errors: validation problems and messages meant for the owner. Everything else stays private.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      const first = err.issues[0];
      return res.status(400).json({ message: first?.message ?? "Please check the form.", field: first?.path.join(".") });
    }
    if (err instanceof UserError) return res.status(err.status).json({ message: err.message });
    const status = (err as { status?: number })?.status;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return res.status(status).json({ message: "That request could not be read." });
    }
    console.error(err);
    res.status(500).json({ message: "Something went wrong on our side. Please try again." });
  });
}

/** Sends every scheduled campaign whose time has come. */
export async function sendDueCampaigns(): Promise<number> {
  const due = await db
    .select({ campaign: campaigns, restaurant: restaurants })
    .from(campaigns)
    .innerJoin(restaurants, eq(campaigns.restaurantId, restaurants.id))
    .where(and(eq(campaigns.status, "scheduled"), lte(campaigns.scheduledAt, new Date())));
  for (const { campaign, restaurant } of due) {
    try {
      await sendCampaign(restaurant, campaign);
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Unknown error";
      await db.update(campaigns).set({ status: "failed", failureReason: reason }).where(eq(campaigns.id, campaign.id));
    }
  }
  return due.length;
}

/** Sends birthday offers for every restaurant that has the birthday message turned on. */
export async function sendBirthdayOffers(): Promise<number> {
  const all = await db
    .select({ restaurant: restaurants })
    .from(restaurants)
    .innerJoin(automations, and(eq(automations.restaurantId, restaurants.id), eq(automations.type, "birthday"), eq(automations.enabled, true)));
  let sent = 0;
  for (const { restaurant } of all) sent += await runBirthdayCheck(restaurant);
  return sent;
}

/** Background jobs for an always-on server: scheduled campaigns every minute, birthday offers every hour. */
export function startJobs() {
  const safely = (job: () => Promise<unknown>) => () => job().catch((err) => console.error("Background job failed:", err));
  setInterval(safely(sendDueCampaigns), 60_000).unref();
  setInterval(safely(sendBirthdayOffers), 3_600_000).unref();
  setTimeout(safely(sendBirthdayOffers), 15_000).unref();
}
