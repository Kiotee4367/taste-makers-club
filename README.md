# Taste Makers Club

A repeat-business club app for restaurants. It does what the booklet
*Unleash the Power of Repeat Business: How a Taste Makers Club Can Increase Your
Restaurant Sales* (Emanuel Rose) describes: build a guest list with permission,
bring guests back with email and text offers, reward the fourth visit, and
track four numbers.

The booklet itself is in the app at `/guide`, with all of its sources.

## What is in the app

| Booklet idea | Where it lives in the app |
|---|---|
| Sign-up form with name, birthday, favorite dish, consent | Guest page `/join/your-restaurant` |
| QR codes on table tents, check presenters, takeout bags | **QR code and table cards** (printable card, one tracked link per spot) |
| Paper cards entered within 24 hours | **Members > Add member** |
| The 10-second staff script, weekly team goal | **Team sign-ups** (leaderboard by server) |
| Welcome, birthday and fourth-visit messages | **Automated messages** |
| Three-visit playbook (Jon Taffer's red napkin method) | **Three-visit playbook**, the red-napkin flag on **Check in a guest**, and an automatic visit-three offer |
| Members-only offers, favorite-dish messages | **Campaigns** (audiences: locals, visitors, one visit away, favorite dish) |
| Four-month content calendar | **Content calendar** (32 ready-made drafts) |
| Four numbers: list growth, clicks, redemptions, member revenue | **Dashboard** |
| Ask, fix, then invite honest reviews from everyone | **Feedback and reviews** (two-question survey, review link shown to every guest) |
| Stay compliant | Consent wording on the form, unsubscribe link and postal address on every email, STOP handling for texts |
| First 30 days | Checklist on the **Dashboard** |

Each restaurant has its own login and its own private guest list.

## What is real and what is simulated

- **Real:** accounts and login, the guest sign-up form, members, visits, rewards
  and reward codes, campaigns, the calendar, surveys, unsubscribes, all numbers.
- **Simulated until connected:** email and text delivery. Without a delivery
  service, messages are saved in the app and labeled "Simulated". Nothing is
  sent to guests. Delivery code for Resend, Mailchimp Transactional and Twilio
  is written but has not been tested against live accounts yet.
- **Not built:** online billing (no card is ever charged), password reset by
  email, point-of-sale connection (staff log visits by hand), posting to social
  media (social items are reminders), more than one location per account.
- **Demo restaurant:** "The Sample Kitchen" is made-up sample data. It never
  sends real messages.
- The Privacy and Terms pages are plain-language drafts. Have an attorney
  review them, and the consent wording, before launch.

## Put it online with Vercel

1. In Vercel, open the project, go to **Storage**, choose **Create Database**,
   pick **Supabase** or **Neon** (both are Postgres), and connect it to this
   project. That adds the database address for you (`POSTGRES_URL` or
   `DATABASE_URL`; the app reads either one).
2. In **Settings > Environment Variables**, make sure these exist:
   `SESSION_SECRET` (any long random text) and `CRON_SECRET` (any long random
   text). Optional: `ADMIN_EMAIL` and `ADMIN_PASSWORD` to create the platform
   admin login, `ENABLE_DEMO=true` to show the "Try the Live Demo" button.
3. Go to **Deployments** and redeploy. The build creates the database tables.

Vercel runs two scheduled jobs (set up automatically): timed campaigns every
5 minutes and birthday offers once a day.

## Settings (environment variables)

| Name | Needed? | What it is |
|---|---|---|
| `DATABASE_URL` (or `POSTGRES_URL`) | Yes | PostgreSQL connection address |
| `SESSION_SECRET` | Yes | Long random text that protects logins |
| `APP_BASE_URL` | Recommended | Your site address, used in links inside messages. On Vercel it defaults to the project's production address |
| `CRON_SECRET` | On Vercel | Lets Vercel run the scheduled jobs |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional | Creates the platform admin login (password of 10 or more characters) |
| `ENABLE_DEMO` | Optional | `true` shows the demo restaurant and button |
| `RESEND_API_KEY` or `MAILCHIMP_TRANSACTIONAL_API_KEY` | For real email | Email delivery service key |
| `EMAIL_FROM_ADDRESS` | For real email | A sender address on a domain verified with that service |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | For real texts | Twilio account details |

For STOP replies, point your Twilio number's incoming-message webhook at
`https://your-site/api/webhooks/twilio/sms`.

Never put these values in the code. Set them in the host's settings.

## For developers

React 18, TypeScript, Vite, Wouter, Tailwind, Radix UI, TanStack Query,
React Hook Form and Zod on the client. Express, Drizzle ORM and PostgreSQL on
the server. Shared types and validation live in `shared/`.

```bash
cp .env.example .env   # then fill in DATABASE_URL and SESSION_SECRET
npm install
npm run dev            # http://localhost:5000, creates tables and sample data
```

```bash
npm run check          # type-check
npm run build          # production build for an always-on server (npm start)
npm run build:vercel   # production build in Vercel's Build Output format
npm run db:generate    # after changing shared/schema.ts
```

- `server/index.ts` is the entry for an always-on server. `server/vercel.ts` is
  the entry for Vercel, packaged by `scripts/build-vercel.mjs`.
- Database changes are SQL files in `migrations/`, applied at startup
  (always-on) or during the build (Vercel).
