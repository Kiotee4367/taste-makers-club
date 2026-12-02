// Loads a local .env file when one exists. Hosting platforms set real environment variables instead.
try {
  process.loadEnvFile();
} catch {
  // No .env file. That is fine.
}

export const isProduction = process.env.NODE_ENV === "production";

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
  onVercel: Boolean(process.env.VERCEL),
  sessionSecret: process.env.SESSION_SECRET ?? "",
  baseUrl: (
    process.env.APP_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${process.env.PORT ?? 5000}`)
  ).replace(/\/+$/, ""),
  port: Number(process.env.PORT ?? 5000),
  adminEmail: (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  enableDemo: process.env.ENABLE_DEMO ? process.env.ENABLE_DEMO === "true" : !isProduction,
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  mailchimpKey: process.env.MAILCHIMP_TRANSACTIONAL_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM_ADDRESS ?? "",
  twilioSid: process.env.TWILIO_ACCOUNT_SID ?? "",
  twilioToken: process.env.TWILIO_AUTH_TOKEN ?? "",
  twilioFrom: process.env.TWILIO_FROM_NUMBER ?? "",
};

if (!env.databaseUrl) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
}
if (isProduction && env.sessionSecret.length < 16) {
  throw new Error("SESSION_SECRET must be set to a long random string in production.");
}
