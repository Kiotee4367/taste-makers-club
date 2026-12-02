import {
  boolean,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

export const pricingPlans = pgTable("pricing_plans", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  priceMonthly: integer("price_monthly").notNull(),
  maxLocations: integer("max_locations").notNull(),
  maxContacts: integer("max_contacts").notNull(),
  features: jsonb("features").$type<string[]>().notNull().default([]),
  popular: boolean("popular").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const restaurants = pgTable("restaurants", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  clubName: varchar("club_name", { length: 120 }).notNull().default("Taste Makers Club"),
  isDemo: boolean("is_demo").notNull().default(false),
  planId: integer("plan_id").references(() => pricingPlans.id),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  // Sign-up form wording
  localAreaLabel: varchar("local_area_label", { length: 120 }).notNull().default("I live nearby"),
  visitorLabel: varchar("visitor_label", { length: 120 }).notNull().default("I'm visiting"),
  brandColor: varchar("brand_color", { length: 9 }).notNull().default("#2563eb"),
  // Rewards
  welcomeReward: varchar("welcome_reward", { length: 200 }).notNull().default("a free dessert on your next visit"),
  // Offer handed over on visit two to earn visit three (the three-visit playbook)
  returnReward: varchar("return_reward", { length: 200 }).notNull().default("a free appetizer on your next visit"),
  // What each free item costs the restaurant, so the owner can price the playbook
  welcomeRewardCostCents: integer("welcome_reward_cost_cents"),
  returnRewardCostCents: integer("return_reward_cost_cents"),
  visitGoal: integer("visit_goal").notNull().default(4),
  visitGoalReward: varchar("visit_goal_reward", { length: 200 }).notNull().default("a free dessert"),
  birthdayReward: varchar("birthday_reward", { length: 200 }).notNull().default("a birthday treat on us"),
  birthdayLeadDays: integer("birthday_lead_days").notNull().default(10),
  weeklySignupGoal: integer("weekly_signup_goal").notNull().default(25),
  // Compliance and sender details
  senderName: varchar("sender_name", { length: 120 }),
  replyToEmail: varchar("reply_to_email", { length: 200 }),
  postalAddress: varchar("postal_address", { length: 300 }),
  googleReviewUrl: varchar("google_review_url", { length: 500 }),
  checklist: jsonb("checklist").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 200 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  restaurantId: integer("restaurant_id")
    .notNull()
    .references(() => restaurants.id, { onDelete: "cascade" }),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Table shape expected by connect-pg-simple
export const sessions = pgTable(
  "session",
  {
    sid: varchar("sid").primaryKey(),
    sess: json("sess").notNull(),
    expire: timestamp("expire", { precision: 6 }).notNull(),
  },
  (t) => [index("IDX_session_expire").on(t.expire)],
);

export const staff = pgTable("staff", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id")
    .notNull()
    .references(() => restaurants.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(),
  role: varchar("role", { length: 80 }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const members = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }),
    email: varchar("email", { length: 200 }),
    phone: varchar("phone", { length: 20 }),
    birthMonth: integer("birth_month"),
    birthDay: integer("birth_day"),
    favoriteDish: varchar("favorite_dish", { length: 160 }),
    diningFrequency: varchar("dining_frequency", { length: 20 }),
    residency: varchar("residency", { length: 10 }),
    heardAbout: varchar("heard_about", { length: 200 }),
    emailConsent: boolean("email_consent").notNull().default(false),
    emailConsentAt: timestamp("email_consent_at", { withTimezone: true }),
    smsConsent: boolean("sms_consent").notNull().default(false),
    smsConsentAt: timestamp("sms_consent_at", { withTimezone: true }),
    smsConsentText: text("sms_consent_text"),
    source: varchar("source", { length: 60 }),
    entryMethod: varchar("entry_method", { length: 12 }).notNull().default("manual"),
    staffId: integer("staff_id").references(() => staff.id, { onDelete: "set null" }),
    visitCount: integer("visit_count").notNull().default(0),
    lastVisitAt: timestamp("last_visit_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("members_restaurant_idx").on(t.restaurantId),
    index("members_email_idx").on(t.restaurantId, t.email),
    index("members_phone_idx").on(t.restaurantId, t.phone),
  ],
);

export const visits = pgTable(
  "visits",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents"),
    staffId: integer("staff_id").references(() => staff.id, { onDelete: "set null" }),
    visitedAt: timestamp("visited_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("visits_restaurant_idx").on(t.restaurantId, t.visitedAt)],
);

export const campaigns = pgTable(
  "campaigns",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    channel: varchar("channel", { length: 10 }).notNull(),
    subject: varchar("subject", { length: 200 }),
    body: text("body").notNull().default(""),
    status: varchar("status", { length: 12 }).notNull().default("draft"),
    audience: jsonb("audience").$type<Audience>().notNull().default({}),
    offerText: varchar("offer_text", { length: 200 }),
    offerValidDays: integer("offer_valid_days").notNull().default(14),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    simulated: boolean("simulated").notNull().default(false),
    failureReason: text("failure_reason"),
    calendarKey: varchar("calendar_key", { length: 30 }),
    calendarMonth: integer("calendar_month"),
    calendarWeek: integer("calendar_week"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("campaigns_restaurant_idx").on(t.restaurantId)],
);

export const rewards = pgTable(
  "rewards",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 16 }).notNull(),
    description: varchar("description", { length: 200 }).notNull(),
    code: varchar("code", { length: 12 }).notNull(),
    campaignId: integer("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("rewards_code_idx").on(t.restaurantId, t.code), index("rewards_member_idx").on(t.memberId)],
);

export const automations = pgTable(
  "automations",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 16 }).notNull(),
    enabled: boolean("enabled").notNull().default(true),
    sendEmail: boolean("send_email").notNull().default(true),
    sendSms: boolean("send_sms").notNull().default(false),
    emailSubject: varchar("email_subject", { length: 200 }).notNull(),
    emailBody: text("email_body").notNull(),
    smsBody: text("sms_body").notNull(),
  },
  (t) => [uniqueIndex("automations_type_idx").on(t.restaurantId, t.type)],
);

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    campaignId: integer("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    automationType: varchar("automation_type", { length: 16 }),
    rewardId: integer("reward_id").references(() => rewards.id, { onDelete: "set null" }),
    channel: varchar("channel", { length: 10 }).notNull(),
    toAddress: varchar("to_address", { length: 200 }).notNull(),
    subject: varchar("subject", { length: 200 }),
    body: text("body").notNull(),
    status: varchar("status", { length: 12 }).notNull(),
    error: text("error"),
    token: varchar("token", { length: 40 }).notNull().unique(),
    clickedAt: timestamp("clicked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("messages_restaurant_idx").on(t.restaurantId, t.createdAt),
    index("messages_campaign_idx").on(t.campaignId),
    index("messages_member_idx").on(t.memberId),
  ],
);

export const surveyResponses = pgTable("survey_responses", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id")
    .notNull()
    .references(() => restaurants.id, { onDelete: "cascade" }),
  memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const monthlySales = pgTable(
  "monthly_sales",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    month: varchar("month", { length: 7 }).notNull(),
    totalCents: integer("total_cents").notNull(),
  },
  (t) => [uniqueIndex("monthly_sales_idx").on(t.restaurantId, t.month)],
);

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 200 }).notNull(),
  name: varchar("name", { length: 120 }),
  restaurantName: varchar("restaurant_name", { length: 160 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type PricingPlan = typeof pricingPlans.$inferSelect;
export type Restaurant = typeof restaurants.$inferSelect;
export type User = typeof users.$inferSelect;
export type Staff = typeof staff.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Visit = typeof visits.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Reward = typeof rewards.$inferSelect;
export type Automation = typeof automations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type SurveyResponse = typeof surveyResponses.$inferSelect;
export type Lead = typeof leads.$inferSelect;

export const DINING_FREQUENCIES = ["weekly", "monthly", "few_per_year", "first_visit"] as const;
export const FREQUENCY_LABELS: Record<(typeof DINING_FREQUENCIES)[number], string> = {
  weekly: "Once a week or more",
  monthly: "Once a month",
  few_per_year: "A few times a year",
  first_visit: "This is my first visit",
};
export const RESIDENCIES = ["local", "visitor"] as const;
export const CHANNELS = ["email", "sms", "social"] as const;
export const CAMPAIGN_STATUSES = ["draft", "scheduled", "sent", "failed"] as const;
export const AUTOMATION_TYPES = ["welcome", "return_visit", "visit_goal", "birthday"] as const;
export type AutomationType = (typeof AUTOMATION_TYPES)[number];
export type Channel = (typeof CHANNELS)[number];

/* ------------------------------------------------------------------ */
/* Validation (shared by client and server)                            */
/* ------------------------------------------------------------------ */

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());
const optionalEmail = z.preprocess(
  blankToUndefined,
  z.string().trim().toLowerCase().email("Enter a valid email address").max(200).optional(),
);
const optionalPhone = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .refine((v) => normalizePhone(v) !== null, "Enter a 10-digit mobile number")
    .optional(),
);
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(min).max(max).optional(),
  );

const optionalMoney = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
  z.number().min(0, "Enter an amount of 0 or more").max(1000).optional(),
);

/** Returns a US number in +1XXXXXXXXXX form, or null when it is not a valid 10-digit number. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (ten.length !== 10 || ten[0] === "0" || ten[0] === "1") return null;
  return `+1${ten}`;
}

export function daysInMonth(month: number): number {
  return [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;
}

const memberFields = {
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: optionalText(80),
  email: optionalEmail,
  phone: optionalPhone,
  birthMonth: optionalInt(1, 12),
  birthDay: optionalInt(1, 31),
  favoriteDish: optionalText(160),
  diningFrequency: z.preprocess(blankToUndefined, z.enum(DINING_FREQUENCIES).optional()),
  residency: z.preprocess(blankToUndefined, z.enum(RESIDENCIES).optional()),
  heardAbout: optionalText(200),
  emailConsent: z.boolean().default(false),
  smsConsent: z.boolean().default(false),
};

type MemberShape = {
  email?: string;
  phone?: string;
  birthMonth?: number;
  birthDay?: number;
  emailConsent: boolean;
  smsConsent: boolean;
};

function memberRules(v: MemberShape, ctx: z.RefinementCtx, requireConsent: boolean) {
  if (!v.email && !v.phone) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Enter an email or a mobile number" });
  }
  if (v.emailConsent && !v.email) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Enter an email to receive emails" });
  }
  if (v.smsConsent && !v.phone) {
    ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter a mobile number to receive texts" });
  }
  if (requireConsent && !v.emailConsent && !v.smsConsent) {
    ctx.addIssue({
      code: "custom",
      path: ["emailConsent"],
      message: "Choose email, text, or both so we can send your reward",
    });
  }
  if ((v.birthMonth && !v.birthDay) || (!v.birthMonth && v.birthDay)) {
    ctx.addIssue({ code: "custom", path: ["birthDay"], message: "Enter both month and day" });
  }
  if (v.birthMonth && v.birthDay && v.birthDay > daysInMonth(v.birthMonth)) {
    ctx.addIssue({ code: "custom", path: ["birthDay"], message: "That day does not exist in that month" });
  }
}

/** Guest-facing sign-up form (QR code). */
export const joinSchema = z
  .object({
    ...memberFields,
    source: optionalText(60),
    staffId: optionalInt(1, 2147483647),
    // Hidden field real guests never fill in. Bots do.
    website: z.string().max(200).optional(),
  })
  .superRefine((v, ctx) => memberRules(v, ctx, true));
export type JoinInput = z.input<typeof joinSchema>;

/** Staff entry of a paper card, or editing a member. */
export const memberSchema = z
  .object({
    ...memberFields,
    source: optionalText(60),
    staffId: optionalInt(1, 2147483647),
    notes: optionalText(2000),
    entryMethod: z.enum(["paper", "manual", "import", "qr"]).default("manual"),
  })
  .superRefine((v, ctx) => memberRules(v, ctx, false));
export type MemberInput = z.input<typeof memberSchema>;

export const audienceSchema = z.object({
  residency: z.enum(RESIDENCIES).optional(),
  diningFrequency: z.enum(DINING_FREQUENCIES).optional(),
  favoriteDish: z.string().trim().max(80).optional(),
  birthdayMonth: z.number().int().min(1).max(12).optional(),
  visitsMin: z.number().int().min(0).optional(),
  visitsMax: z.number().int().min(0).optional(),
});
export type Audience = z.infer<typeof audienceSchema>;

export const campaignSchema = z
  .object({
    name: z.string().trim().min(1, "Give the campaign a name").max(160),
    channel: z.enum(CHANNELS),
    subject: optionalText(200),
    body: z.string().trim().min(1, "Write the message").max(10000),
    audience: audienceSchema.default({}),
    offerText: optionalText(200),
    offerValidDays: z.coerce.number().int().min(1).max(365).default(14),
    scheduledAt: z.preprocess(blankToUndefined, z.string().datetime({ offset: true }).optional()),
  })
  .superRefine((v, ctx) => {
    if (v.channel === "email" && !v.subject) {
      ctx.addIssue({ code: "custom", path: ["subject"], message: "Emails need a subject line" });
    }
    if (v.channel === "sms" && v.body.length > 480) {
      ctx.addIssue({ code: "custom", path: ["body"], message: "Keep texts under 480 characters" });
    }
  });
export type CampaignInput = z.input<typeof campaignSchema>;

export const automationSchema = z.object({
  enabled: z.boolean(),
  sendEmail: z.boolean(),
  sendSms: z.boolean(),
  emailSubject: z.string().trim().min(1, "Add a subject line").max(200),
  emailBody: z.string().trim().min(1, "Write the email").max(10000),
  smsBody: z.string().trim().min(1, "Write the text").max(480),
});
export type AutomationInput = z.infer<typeof automationSchema>;

export const restaurantSettingsSchema = z.object({
  name: z.string().trim().min(2, "Enter your restaurant name").max(120),
  clubName: z.string().trim().min(2).max(120),
  localAreaLabel: z.string().trim().min(2).max(120),
  visitorLabel: z.string().trim().min(2).max(120),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a color"),
  welcomeReward: z.string().trim().min(2).max(200),
  returnReward: z.string().trim().min(2).max(200),
  welcomeRewardCost: optionalMoney,
  returnRewardCost: optionalMoney,
  visitGoal: z.coerce.number().int().min(2).max(20),
  visitGoalReward: z.string().trim().min(2).max(200),
  birthdayReward: z.string().trim().min(2).max(200),
  birthdayLeadDays: z.coerce.number().int().min(0).max(30),
  weeklySignupGoal: z.coerce.number().int().min(1).max(10000),
  senderName: optionalText(120),
  replyToEmail: optionalEmail,
  postalAddress: optionalText(300),
  googleReviewUrl: z.preprocess(blankToUndefined, z.string().trim().regex(/^https:\/\/\S+$/i, "Paste the full link, starting with https://").max(500).optional()),
});
export type RestaurantSettingsInput = z.input<typeof restaurantSettingsSchema>;

export const registerSchema = z.object({
  restaurantName: z.string().trim().min(2, "Enter your restaurant name").max(120),
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  password: z.string().min(10, "Use at least 10 characters").max(200),
  planSlug: z.string().max(40).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const leadSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  name: optionalText(120),
  restaurantName: optionalText(160),
});
export type LeadInput = z.input<typeof leadSchema>;

export const staffSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  role: optionalText(80),
  active: z.boolean().default(true),
});
export type StaffInput = z.input<typeof staffSchema>;

export const visitSchema = z.object({
  amount: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(0).max(100000).optional(),
  ),
  staffId: optionalInt(1, 2147483647),
});

export const surveySchema = z.object({
  rating: z.coerce.number().int().min(1, "Pick a rating").max(5),
  comment: optionalText(2000),
});
export type SurveyInput = z.input<typeof surveySchema>;

/** The exact text-message consent wording shown to guests. Stored with each consent record. */
export function smsConsentText(restaurantName: string): string {
  return `Yes, text me offers at the mobile number above. By checking this box, I agree to receive recurring automated marketing text messages from ${restaurantName}. Consent is not a condition of purchase. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help.`;
}
export const EMAIL_CONSENT_TEXT = "Yes, email me offers and news. I can unsubscribe at any time.";

/** Words that end text consent. All seven must be honored (FCC). */
export const SMS_OPT_OUT_KEYWORDS = ["STOP", "QUIT", "END", "REVOKE", "OPT OUT", "OPTOUT", "CANCEL", "UNSUBSCRIBE"];
