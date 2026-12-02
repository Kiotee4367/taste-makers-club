import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { env } from "./env";
import { hashPassword } from "./auth";
import { ensureAutomations } from "./messaging";
import {
  campaigns,
  members,
  messages,
  monthlySales,
  pricingPlans,
  restaurants,
  rewards,
  staff,
  surveyResponses,
  users,
  visits,
} from "@shared/schema";

const everyPlan = [
  "Unlimited email campaigns",
  "Unlimited text campaigns",
  "QR code sign-up and printable table cards",
  "Welcome, birthday and visit-reward messages",
];

const PLANS = [
  { slug: "starter", name: "Starter", priceMonthly: 49, maxLocations: 2, maxContacts: 5000, popular: false, sortOrder: 1, features: [...everyPlan, "Email support"] },
  { slug: "growth", name: "Growth", priceMonthly: 79, maxLocations: 5, maxContacts: 15000, popular: true, sortOrder: 2, features: ["Everything in Starter", "Four-month content calendar", "Team sign-up leaderboard", "Priority support"] },
  { slug: "business", name: "Business", priceMonthly: 99, maxLocations: 9, maxContacts: 50000, popular: false, sortOrder: 3, features: ["Everything in Growth", "Guest feedback and review invitations", "Phone support", "Dedicated account manager"] },
];

async function seedPlans() {
  for (const plan of PLANS) {
    await db.insert(pricingPlans).values(plan).onConflictDoNothing({ target: pricingPlans.slug });
  }
}

/** The platform admin account comes only from environment variables, never from public sign-up. */
async function seedAdmin() {
  if (!env.adminEmail || env.adminPassword.length < 10) return;
  const passwordHash = await hashPassword(env.adminPassword);
  const [existing] = await db.select().from(users).where(eq(users.email, env.adminEmail));
  if (existing) {
    await db.update(users).set({ isAdmin: true, passwordHash }).where(eq(users.id, existing.id));
    return;
  }
  const [hq] = await db
    .insert(restaurants)
    .values({ name: "Taste Makers HQ", slug: `hq-${randomBytes(3).toString("hex")}` })
    .returning();
  await ensureAutomations(hq.id);
  await db.insert(users).values({ email: env.adminEmail, name: "Admin", passwordHash, restaurantId: hq.id, isAdmin: true });
}

// Small repeatable random generator so the sample data looks the same every time.
function rng(seedValue: number) {
  let a = seedValue;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Alex", "Jordan", "Taylor", "Morgan", "Casey", "Riley", "Jamie", "Avery", "Quinn", "Drew", "Sam", "Robin", "Cameron", "Dana", "Elliot", "Harper", "Jesse", "Kai", "Logan", "Parker", "Reese", "Rowan", "Sage", "Skyler"];
const LAST = ["Sample", "Example", "Testa", "Demo", "Placeholder", "Mockford", "Specimen", "Trial"];
const DISHES = ["Short rib", "Wood-fired pizza", "Brunch hash", "Caesar salad", "Fish tacos", "Mushroom risotto", "House burger", "Tiramisu", "Steak frites", "Roasted chicken"];
const SOURCES = ["table-tent", "table-tent", "table-tent", "check-presenter", "host-stand", "bar", "takeout-bag", "website", "sponsored-article"];
const HEARD = ["A friend", "Walked by", "Google", "Instagram", "Local news article", null];
const DAY = 86_400_000;

async function seedDemo() {
  if (!env.enableDemo) return;
  const [existing] = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.isDemo, true));
  if (existing) return;

  const rand = rng(4);
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)];
  const token = () => randomBytes(18).toString("base64url");
  const now = Date.now();
  const [growth] = await db.select().from(pricingPlans).where(eq(pricingPlans.slug, "growth"));

  const [r] = await db
    .insert(restaurants)
    .values({
      name: "The Sample Kitchen",
      slug: "sample-kitchen",
      isDemo: true,
      planId: growth?.id,
      localAreaLabel: "Reno, Sparks or nearby",
      visitorLabel: "Visiting Northern Nevada",
      senderName: "The Sample Kitchen",
      replyToEmail: "hello@samplekitchen.example",
      postalAddress: "123 Sample Street, Reno, NV 89501",
      googleReviewUrl: "https://www.google.com/maps",
      welcomeRewardCostCents: 180,
      returnRewardCostCents: 320,
      checklist: ["reward", "qr", "script"],
      createdAt: new Date(now - 75 * DAY),
    })
    .returning();
  await ensureAutomations(r.id);
  await db.insert(users).values({
    email: "demo@samplekitchen.example",
    name: "Demo Owner",
    // Random password nobody knows. The demo is entered with the "Try the demo" button only.
    passwordHash: await hashPassword(randomBytes(24).toString("hex")),
    restaurantId: r.id,
  });
  const team = await db
    .insert(staff)
    .values(["Maya (server)", "Luis (server)", "Priya (host)", "Ben (bartender)"].map((n) => ({ restaurantId: r.id, name: n.split(" (")[0], role: n.split("(")[1].replace(")", "") })))
    .returning();

  // Members joined over the last ten weeks, a few more each week.
  const memberRows = [];
  let n = 0;
  for (let week = 9; week >= 0; week--) {
    const joins = 4 + (9 - week) + Math.floor(rand() * 4);
    for (let i = 0; i < joins; i++) {
      n++;
      const first = pick(FIRST);
      const last = pick(LAST);
      const hasEmail = rand() < 0.92;
      const hasPhone = rand() < 0.7;
      const joined = new Date(now - week * 7 * DAY - Math.floor(rand() * 6.5 * DAY));
      const visitor = rand() < 0.28;
      memberRows.push({
        restaurantId: r.id,
        firstName: first,
        lastName: last,
        email: hasEmail || !hasPhone ? `${first.toLowerCase()}.${last.toLowerCase()}${n}@example.com` : null,
        phone: hasPhone ? `+1775555${String(100 + n).padStart(4, "0")}` : null,
        birthMonth: 1 + Math.floor(rand() * 12),
        birthDay: 1 + Math.floor(rand() * 28),
        favoriteDish: pick(DISHES),
        diningFrequency: visitor ? pick(["few_per_year", "first_visit"]) : pick(["weekly", "monthly", "monthly", "few_per_year", "first_visit"]),
        residency: visitor ? "visitor" : "local",
        heardAbout: pick(HEARD),
        emailConsent: hasEmail || !hasPhone,
        emailConsentAt: joined,
        smsConsent: hasPhone && rand() < 0.75,
        smsConsentAt: joined,
        source: pick(SOURCES),
        entryMethod: rand() < 0.85 ? "qr" : "paper",
        staffId: rand() < 0.8 ? pick(team).id : null,
        createdAt: joined,
      });
    }
  }
  const inserted = await db.insert(members).values(memberRows).returning();

  // Visits, and the rewards that go with them.
  const visitRows = [];
  const rewardRows = [];
  let codeN = 0;
  const code = () => `DEMO${String(++codeN).padStart(3, "0")}`;
  for (const m of inserted) {
    const ageDays = (now - m.createdAt.getTime()) / DAY;
    const maxVisits = m.residency === "visitor" ? 2 : Math.min(7, 1 + Math.floor(ageDays / 9));
    const visitCount = Math.max(1, Math.floor(rand() * (maxVisits + 1)));
    let last = m.createdAt;
    for (let v = 0; v < visitCount; v++) {
      const when = v === 0 ? m.createdAt : new Date(m.createdAt.getTime() + ((v + rand() * 0.6) / visitCount) * ageDays * DAY);
      if (when.getTime() > now) continue;
      last = when;
      visitRows.push({ restaurantId: r.id, memberId: m.id, visitedAt: when, amountCents: 2800 + Math.floor(rand() * 11200), staffId: pick(team).id });
    }
    const counted = visitRows.filter((v) => v.memberId === m.id).length;
    await db.update(members).set({ visitCount: counted, lastVisitAt: last }).where(eq(members.id, m.id));
    m.visitCount = counted;
    rewardRows.push({
      restaurantId: r.id, memberId: m.id, type: "welcome", description: r.welcomeReward, code: code(),
      issuedAt: m.createdAt, expiresAt: new Date(m.createdAt.getTime() + 60 * DAY),
      redeemedAt: counted >= 2 && rand() < 0.7 ? new Date(Math.min(now, m.createdAt.getTime() + (5 + rand() * 20) * DAY)) : null,
    });
    if (counted >= 2) {
      rewardRows.push({
        restaurantId: r.id, memberId: m.id, type: "return_visit", description: r.returnReward, code: code(),
        issuedAt: last, expiresAt: new Date(last.getTime() + 60 * DAY),
        redeemedAt: counted >= 3 && rand() < 0.6 ? new Date(Math.min(now, last.getTime() + 2 * DAY)) : null,
      });
    }
    if (counted >= r.visitGoal) {
      rewardRows.push({
        restaurantId: r.id, memberId: m.id, type: "visit_goal", description: r.visitGoalReward, code: code(),
        issuedAt: last, expiresAt: new Date(last.getTime() + 60 * DAY),
        redeemedAt: rand() < 0.45 ? new Date(Math.min(now, last.getTime() + 6 * DAY)) : null,
      });
    }
  }
  await db.insert(visits).values(visitRows);
  await db.insert(rewards).values(rewardRows);

  // Welcome messages already "sent" by the automation.
  const welcomeMessages = [];
  for (const m of inserted) {
    if (m.emailConsent && m.email) {
      welcomeMessages.push({
        restaurantId: r.id, memberId: m.id, automationType: "welcome", channel: "email", toAddress: m.email,
        subject: `Welcome to the ${r.clubName}, ${m.firstName}!`, body: "(sample welcome email)", status: "simulated",
        token: token(), createdAt: m.createdAt, clickedAt: rand() < 0.3 ? new Date(m.createdAt.getTime() + 3_600_000) : null,
      });
    }
  }
  await db.insert(messages).values(welcomeMessages);

  // Two sent campaigns and two drafts.
  const emailable = inserted.filter((m) => m.emailConsent && m.email);
  const textable = inserted.filter((m) => m.smsConsent && m.phone);
  const [offerCampaign, textCampaign] = await db
    .insert(campaigns)
    .values([
      {
        restaurantId: r.id, name: "Tuesday members-only offer", channel: "email",
        subject: "Members only: Tuesday at The Sample Kitchen",
        body: "Hi {{first_name}},\n\nThis Tuesday, Taste Makers get {{offer}}.\n\nShow this code to your server: {{offer_link}}\n\nSee you soon,\n{{restaurant}}",
        offerText: "a free appetizer with any entree", status: "sent", simulated: true,
        sentAt: new Date(now - 12 * DAY), createdAt: new Date(now - 13 * DAY),
      },
      {
        restaurantId: r.id, name: "Tuesday offer reminder", channel: "sms",
        body: "{{restaurant}}: Tonight only for Taste Makers: {{offer}}. Your code: {{offer_link}}",
        offerText: "a free appetizer with any entree", status: "sent", simulated: true,
        sentAt: new Date(now - 11 * DAY), createdAt: new Date(now - 13 * DAY),
      },
      {
        restaurantId: r.id, name: "Short rib is back", channel: "email",
        subject: "{{first_name}}, short rib is back on the menu",
        body: "Hi {{first_name}},\n\nYou told us your favorite is {{favorite_dish}}. It returns to the menu this Friday, and members hear first.\n\nSee you soon,\n{{restaurant}}",
        audience: { favoriteDish: "short rib" }, status: "draft",
      },
      {
        restaurantId: r.id, name: "One visit away nudge", channel: "sms",
        body: "{{restaurant}}: {{first_name}}, you are one visit away from your {{club}} reward. See you this week?",
        audience: { visitsMin: r.visitGoal - 1, visitsMax: r.visitGoal - 1 }, status: "draft",
      },
    ])
    .returning();

  for (const [campaign, audience, clickRate, redeemRate] of [
    [offerCampaign, emailable, 0.06, 0.09],
    [textCampaign, textable, 0.11, 0.07],
  ] as const) {
    const sentAt = campaign.sentAt!;
    const offers = await db
      .insert(rewards)
      .values(
        audience.map((m) => ({
          restaurantId: r.id, memberId: m.id, type: "offer", description: campaign.offerText!, code: code(), campaignId: campaign.id,
          issuedAt: sentAt, expiresAt: new Date(sentAt.getTime() + 14 * DAY),
          redeemedAt: rand() < redeemRate ? new Date(sentAt.getTime() + (1 + rand() * 3) * DAY) : null,
        })),
      )
      .returning();
    await db.insert(messages).values(
      audience.map((m, i) => ({
        restaurantId: r.id, memberId: m.id, campaignId: campaign.id, rewardId: offers[i].id, channel: campaign.channel,
        toAddress: (campaign.channel === "email" ? m.email : m.phone)!, subject: campaign.subject, body: "(sample campaign message)",
        status: "simulated", token: token(), createdAt: sentAt,
        clickedAt: offers[i].redeemedAt || rand() < clickRate ? new Date(sentAt.getTime() + 5_400_000) : null,
      })),
    );
  }

  const comments = ["Loved the short rib. Service was quick.", "Great food, but the wait for a table was long.", "Our server remembered my usual. Made my night.", "Music was a little loud.", "Best brunch in town.", null, null, "Dessert was wonderful.", "Parking was hard to find."];
  await db.insert(surveyResponses).values(
    Array.from({ length: 14 }, (_, i) => ({
      restaurantId: r.id, memberId: pick(inserted).id, rating: pick([5, 5, 5, 4, 4, 4, 3, 2]), comment: pick(comments),
      createdAt: new Date(now - (i * 2 + rand()) * DAY),
    })),
  );
  await db.insert(monthlySales).values({ restaurantId: r.id, month: new Date().toISOString().slice(0, 7), totalCents: 8_400_000 });
}

export async function seed() {
  await seedPlans();
  await seedAdmin();
  await seedDemo();
}
