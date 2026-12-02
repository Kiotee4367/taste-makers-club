import { randomBytes } from "node:crypto";
import { and, eq, gte, ilike, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import { db } from "./db";
import { env } from "./env";
import {
  AUTOMATION_TYPES,
  automations,
  campaigns,
  members,
  messages,
  rewards,
  type Audience,
  type AutomationType,
  type Campaign,
  type Member,
  type Message,
  type Restaurant,
  type Reward,
} from "@shared/schema";
import { AUTOMATION_DEFAULTS } from "@shared/content";

/** An error whose message is safe and useful to show to the restaurant owner. */
export class UserError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/* Provider status                                                     */
/* ------------------------------------------------------------------ */

export function emailProvider(): "resend" | "mailchimp" | null {
  if (!env.emailFrom) return null;
  if (env.resendApiKey) return "resend";
  if (env.mailchimpKey) return "mailchimp";
  return null;
}

export function smsConfigured(): boolean {
  return Boolean(env.twilioSid && env.twilioToken && env.twilioFrom);
}

/** True when a send for this restaurant will be logged only, not delivered. */
export function isSimulated(restaurant: Restaurant, channel: "email" | "sms"): boolean {
  if (restaurant.isDemo) return true;
  return channel === "email" ? emailProvider() === null : !smsConfigured();
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function newToken(): string {
  return randomBytes(18).toString("base64url");
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode(): string {
  const bytes = randomBytes(6);
  let out = "";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, key: string) => (key in vars ? vars[key] : whole));
}

function templateVars(restaurant: Restaurant, member: Member, token: string, offer: string | null) {
  return {
    first_name: member.firstName,
    favorite_dish: member.favoriteDish || "your favorite dish",
    restaurant: restaurant.name,
    club: restaurant.clubName,
    offer: offer ?? "",
    offer_link: `${env.baseUrl}/o/${token}`,
    visits_left: String(Math.max(0, restaurant.visitGoal - member.visitCount)),
    survey_link: `${env.baseUrl}/s/${token}`,
    review_link: restaurant.googleReviewUrl ? `${env.baseUrl}/api/r/${token}` : "",
  };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function textToHtml(text: string): string {
  const linked = escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`);
  return linked.replace(/\n/g, "<br>\n");
}

/* ------------------------------------------------------------------ */
/* Provider calls                                                      */
/* ------------------------------------------------------------------ */

type EmailPayload = { to: string; fromName: string; replyTo?: string | null; subject: string; text: string; html: string; unsubscribeUrl: string };

async function sendEmailViaProvider(provider: "resend" | "mailchimp", p: EmailPayload): Promise<void> {
  if (provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `${p.fromName.replace(/[<>"]/g, "")} <${env.emailFrom}>`,
        to: [p.to],
        subject: p.subject,
        text: p.text,
        html: p.html,
        ...(p.replyTo ? { reply_to: p.replyTo } : {}),
        headers: { "List-Unsubscribe": `<${p.unsubscribeUrl}>` },
      }),
    });
    if (!res.ok) throw new Error(`Email provider refused the message (status ${res.status})`);
    return;
  }
  const res = await fetch("https://mandrillapp.com/api/1.0/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: env.mailchimpKey,
      message: {
        from_email: env.emailFrom,
        from_name: p.fromName,
        to: [{ email: p.to, type: "to" }],
        subject: p.subject,
        text: p.text,
        html: p.html,
        headers: { "List-Unsubscribe": `<${p.unsubscribeUrl}>`, ...(p.replyTo ? { "Reply-To": p.replyTo } : {}) },
      },
    }),
  });
  if (!res.ok) throw new Error(`Email provider refused the message (status ${res.status})`);
  const body = (await res.json()) as { status?: string; reject_reason?: string }[];
  const first = body[0];
  if (first && (first.status === "rejected" || first.status === "invalid")) {
    throw new Error(`Email was ${first.status}${first.reject_reason ? `: ${first.reject_reason}` : ""}`);
  }
}

async function sendSmsViaTwilio(to: string, body: string): Promise<void> {
  const auth = Buffer.from(`${env.twilioSid}:${env.twilioToken}`).toString("base64");
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.twilioSid)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: env.twilioFrom, Body: body }),
  });
  if (!res.ok) throw new Error(`Text provider refused the message (status ${res.status})`);
}

/* ------------------------------------------------------------------ */
/* Rewards                                                             */
/* ------------------------------------------------------------------ */

export async function issueReward(args: {
  restaurant: Restaurant;
  memberId: number;
  type: AutomationType | "offer";
  description: string;
  expiresAt: Date | null;
  campaignId?: number;
}): Promise<Reward> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const [row] = await db
      .insert(rewards)
      .values({
        restaurantId: args.restaurant.id,
        memberId: args.memberId,
        type: args.type,
        description: args.description,
        code: newCode(),
        campaignId: args.campaignId,
        expiresAt: args.expiresAt,
      })
      .onConflictDoNothing()
      .returning();
    if (row) return row;
  }
  throw new Error("Could not create a unique reward code");
}

/* ------------------------------------------------------------------ */
/* Sending one message                                                 */
/* ------------------------------------------------------------------ */

type SendArgs = {
  restaurant: Restaurant;
  member: Member;
  channel: "email" | "sms";
  subject?: string | null;
  body: string;
  offer?: string | null;
  rewardId?: number;
  campaignId?: number;
  automationType?: AutomationType;
};

/**
 * Sends (or simulates) one message to one member. Returns null when the member
 * has not given permission for the channel, so nothing is sent or logged.
 */
export async function sendToMember(args: SendArgs): Promise<Message | null> {
  const { restaurant, member, channel } = args;
  const to = channel === "email" ? member.email : member.phone;
  const consent = channel === "email" ? member.emailConsent : member.smsConsent;
  if (!to || !consent) return null;

  const token = newToken();
  const vars = templateVars(restaurant, member, token, args.offer ?? null);
  const subject = args.subject ? renderTemplate(args.subject, vars) : null;
  let body = renderTemplate(args.body, vars);
  const simulated = isSimulated(restaurant, channel);

  let status: "sent" | "simulated" | "failed" = simulated ? "simulated" : "sent";
  let error: string | null = null;

  try {
    if (channel === "email") {
      if (!restaurant.postalAddress) {
        throw new UserError("Add your postal address in Settings before sending email. The CAN-SPAM Act requires it.");
      }
      const unsubscribeUrl = `${env.baseUrl}/u/${token}`;
      const footer = `\n\n--\n${restaurant.name}\n${restaurant.postalAddress}\nYou are receiving this because you joined the ${restaurant.clubName}.\nUnsubscribe: ${unsubscribeUrl}`;
      body += footer;
      if (!simulated) {
        await sendEmailViaProvider(emailProvider()!, {
          to,
          fromName: restaurant.senderName || restaurant.name,
          replyTo: restaurant.replyToEmail,
          subject: subject ?? restaurant.name,
          text: body,
          html: textToHtml(body),
          unsubscribeUrl,
        });
      }
    } else {
      if (!/reply stop/i.test(body)) body += " Reply STOP to opt out.";
      if (!simulated) await sendSmsViaTwilio(to, body);
    }
  } catch (err) {
    status = "failed";
    error = err instanceof Error ? err.message : "Unknown error";
  }

  const [row] = await db
    .insert(messages)
    .values({
      restaurantId: restaurant.id,
      memberId: member.id,
      campaignId: args.campaignId,
      automationType: args.automationType,
      rewardId: args.rewardId,
      channel,
      toAddress: to,
      subject,
      body,
      status,
      error,
      token,
    })
    .returning();
  return row;
}

/* ------------------------------------------------------------------ */
/* Automated messages                                                  */
/* ------------------------------------------------------------------ */

export async function ensureAutomations(restaurantId: number) {
  for (const type of AUTOMATION_TYPES) {
    await db
      .insert(automations)
      .values({ restaurantId, type, ...AUTOMATION_DEFAULTS[type], sendEmail: true, sendSms: type === "welcome" })
      .onConflictDoNothing();
  }
}

/** Issues the reward for an automated flow and sends it on every channel the member allowed. */
export async function runAutomation(
  restaurant: Restaurant,
  member: Member,
  type: AutomationType,
  reward: { description: string; expiresAt: Date | null },
): Promise<Reward> {
  const issued = await issueReward({
    restaurant,
    memberId: member.id,
    type,
    description: reward.description,
    expiresAt: reward.expiresAt,
  });
  const [auto] = await db
    .select()
    .from(automations)
    .where(and(eq(automations.restaurantId, restaurant.id), eq(automations.type, type)));
  if (!auto?.enabled) return issued;
  const base = { restaurant, member, offer: reward.description, rewardId: issued.id, automationType: type };
  if (auto.sendEmail) await sendToMember({ ...base, channel: "email", subject: auto.emailSubject, body: auto.emailBody });
  if (auto.sendSms) await sendToMember({ ...base, channel: "sms", body: auto.smsBody });
  return issued;
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}

export function welcomeRewardFor(restaurant: Restaurant) {
  return { description: restaurant.welcomeReward, expiresAt: daysFromNow(60) };
}

export function returnRewardFor(restaurant: Restaurant) {
  return { description: restaurant.returnReward, expiresAt: daysFromNow(60) };
}

export function visitRewardFor(restaurant: Restaurant) {
  return { description: restaurant.visitGoalReward, expiresAt: daysFromNow(60) };
}

/** The member's next birthday (Feb 29 falls back to Feb 28 in non-leap years). */
export function nextBirthday(month: number, day: number, from = new Date()): Date {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const lastDay = new Date(year, month, 0).getDate();
    const candidate = new Date(year, month - 1, Math.min(day, lastDay));
    if (candidate >= today) return candidate;
  }
  return today;
}

/** Sends birthday offers to members whose birthday is coming up. Safe to run as often as you like. */
export async function runBirthdayCheck(restaurant: Restaurant): Promise<number> {
  const withBirthdays = await db
    .select()
    .from(members)
    .where(and(eq(members.restaurantId, restaurant.id), isNotNull(members.birthMonth), isNotNull(members.birthDay)));
  const horizon = daysFromNow(restaurant.birthdayLeadDays);
  let sent = 0;
  for (const member of withBirthdays) {
    const birthday = nextBirthday(member.birthMonth!, member.birthDay!);
    if (birthday > horizon) continue;
    const [already] = await db
      .select({ id: rewards.id })
      .from(rewards)
      .where(and(eq(rewards.memberId, member.id), eq(rewards.type, "birthday"), gte(rewards.issuedAt, daysFromNow(-300))))
      .limit(1);
    if (already) continue;
    // Good through the end of the birthday month.
    const expiresAt = new Date(birthday.getFullYear(), birthday.getMonth() + 1, 0, 23, 59, 59);
    await runAutomation(restaurant, member, "birthday", { description: restaurant.birthdayReward, expiresAt });
    sent++;
  }
  return sent;
}

/* ------------------------------------------------------------------ */
/* Campaigns                                                           */
/* ------------------------------------------------------------------ */

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function audienceConditions(restaurantId: number, audience: Audience, channel?: "email" | "sms"): SQL[] {
  const c: SQL[] = [eq(members.restaurantId, restaurantId)];
  if (audience.residency) c.push(eq(members.residency, audience.residency));
  if (audience.diningFrequency) c.push(eq(members.diningFrequency, audience.diningFrequency));
  if (audience.favoriteDish) c.push(ilike(members.favoriteDish, `%${escapeLike(audience.favoriteDish)}%`));
  if (audience.birthdayMonth) c.push(eq(members.birthMonth, audience.birthdayMonth));
  if (audience.visitsMin !== undefined) c.push(gte(members.visitCount, audience.visitsMin));
  if (audience.visitsMax !== undefined) c.push(lte(members.visitCount, audience.visitsMax));
  if (channel === "email") c.push(eq(members.emailConsent, true), isNotNull(members.email));
  if (channel === "sms") c.push(eq(members.smsConsent, true), isNotNull(members.phone));
  return c;
}

export async function countAudience(restaurantId: number, audience: Audience, channel?: "email" | "sms") {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(members)
    .where(and(...audienceConditions(restaurantId, audience, channel)));
  return row?.n ?? 0;
}

/** Checks a campaign is ready to go out. Throws a UserError that tells the owner what to fix. */
export function preflight(restaurant: Restaurant, campaign: Campaign) {
  if (campaign.channel === "social") throw new UserError("Social posts are reminders. Post them yourself, then mark them as posted.");
  const text = `${campaign.subject ?? ""} ${campaign.body} ${campaign.offerText ?? ""}`;
  if (/\[[^\]]+\]/.test(text)) {
    throw new UserError("Replace the [bracketed] placeholders with your own details before sending.");
  }
  if (campaign.channel === "email") {
    if (!campaign.subject) throw new UserError("Add a subject line.");
    if (!restaurant.postalAddress) {
      throw new UserError("Add your postal address in Settings before sending email. The CAN-SPAM Act requires it.");
    }
  }
  if (/\{\{\s*offer(_link)?\s*\}\}/.test(text) && !campaign.offerText) {
    throw new UserError("This message mentions an offer. Add the offer text to the campaign.");
  }
  if (/\{\{\s*review_link\s*\}\}/.test(text) && !restaurant.googleReviewUrl) {
    throw new UserError("Add your Google review link in Settings before sending a review invitation.");
  }
}

export async function sendCampaign(restaurant: Restaurant, campaign: Campaign) {
  preflight(restaurant, campaign);
  const channel = campaign.channel as "email" | "sms";
  const recipients = await db
    .select()
    .from(members)
    .where(and(...audienceConditions(restaurant.id, campaign.audience, channel)));
  if (recipients.length === 0) {
    throw new UserError("No members in this audience have given permission for this kind of message yet.");
  }

  // Claim the campaign so a second click or the scheduler cannot send it twice.
  const [claimed] = await db
    .update(campaigns)
    .set({ status: "sent", sentAt: new Date(), failureReason: null, simulated: isSimulated(restaurant, channel) })
    .where(and(eq(campaigns.id, campaign.id), isNull(campaigns.sentAt)))
    .returning();
  if (!claimed) throw new UserError("This campaign has already been sent.");

  let delivered = 0;
  let failed = 0;
  let firstError: string | null = null;
  const expiresAt = campaign.offerText ? daysFromNow(campaign.offerValidDays) : null;

  for (let i = 0; i < recipients.length; i += 10) {
    const batch = recipients.slice(i, i + 10);
    const results = await Promise.all(
      batch.map(async (member) => {
        const reward = campaign.offerText
          ? await issueReward({ restaurant, memberId: member.id, type: "offer", description: campaign.offerText, expiresAt, campaignId: campaign.id })
          : null;
        return sendToMember({
          restaurant,
          member,
          channel,
          subject: campaign.subject,
          body: campaign.body,
          offer: campaign.offerText,
          rewardId: reward?.id,
          campaignId: campaign.id,
        });
      }),
    );
    for (const m of results) {
      if (!m) continue;
      if (m.status === "failed") {
        failed++;
        firstError ??= m.error;
      } else delivered++;
    }
  }

  if (delivered === 0) {
    await db
      .update(campaigns)
      .set({ status: "failed", sentAt: null, failureReason: firstError ?? "No messages could be delivered." })
      .where(eq(campaigns.id, campaign.id));
  }
  return { delivered, failed, simulated: claimed.simulated, error: delivered === 0 ? firstError : null };
}
