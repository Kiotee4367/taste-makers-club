import * as Accordion from "@radix-ui/react-accordion";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarX,
  Check,
  ChevronDown,
  CircleDollarSign,
  Coffee,
  Mail,
  MessageSquare,
  Pizza,
  QrCode,
  Rocket,
  Sparkles,
  Truck,
  UserX,
  Users,
  UtensilsCrossed,
  Wine,
  Zap,
} from "lucide-react";
import { leadSchema, type LeadInput } from "@shared/schema";
import { api } from "@/lib/api";
import { PublicLayout } from "@/components/PublicLayout";
import { PlanCards } from "@/components/PlanCards";
import { DemoButton } from "@/components/DemoButton";
import { Button, Field, Input, LinkButton, errorMessage } from "@/components/ui";

const SOURCES = {
  toastStats: "https://pos.toasttab.com/blog/on-the-line/restaurant-industry-statistics",
  toastLoyalty: "https://pos.toasttab.com/blog/data/restaurant-loyalty-program-return-rate",
  paytronix: "https://www.restaurantdive.com/news/paytronix-2026-loyalty-report-points-based-ai-innovation/816729",
};

function Cite({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-slate-900">
      {children}
    </a>
  );
}

function SectionHeading({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {eyebrow && <p className="inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">{eyebrow}</p>}
      <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 text-lg text-slate-600">{sub}</p>}
    </div>
  );
}

const problems = [
  { icon: UserX, title: "Guests visit once and never return", text: "Without a way to remind them you exist, even happy guests drift to the place down the street." },
  { icon: CalendarX, title: "Empty seats on slow nights", text: "You cannot fill a quiet Tuesday because you have no way to reach your guests quickly." },
  { icon: Sparkles, title: "Marketing feels overwhelming", text: "Most tools are complicated and time-consuming. You are running a restaurant, not an IT department." },
  { icon: CircleDollarSign, title: "Spending on ads with no results", text: "Social and search ads rent you attention. The moment you stop paying, the guests stop coming." },
];

const steps = [
  {
    icon: QrCode,
    title: "Capture guest contacts",
    text: "Print the QR code for your tables, check presenters and takeout bags. Guests scan and join your club in seconds, with their name, birthday and favorite dish.",
    note: "Paper cards work too. Staff can type them in.",
  },
  {
    icon: Mail,
    title: "Send the right message",
    text: "Start from ready-made drafts. Fill a slow night with a members-only offer, or tell the short rib fans when short rib is back.",
    note: "Welcome, birthday and fourth-visit messages run on their own.",
  },
  {
    icon: BarChart3,
    title: "Watch guests return",
    text: "Staff log visits and redeem reward codes at the table. You see who came back, not just who opened an email.",
    note: "Track four numbers: list growth, clicks, redemptions and member revenue.",
  },
];

const features = [
  { icon: Mail, title: "Email campaigns", text: "Weekly emails from ready-made drafts. Your postal address and an unsubscribe link are added for you.", points: ["Four-month content calendar", "Personalized by first name and favorite dish"] },
  { icon: MessageSquare, title: "Text messages", text: "Short reminders for the day of an offer. Sent only to guests who gave written permission.", points: ["Consent wording built in", "STOP replies honored"] },
  { icon: QrCode, title: "QR code sign-ups", text: "Turn every table, check presenter and takeout bag into a sign-up spot.", points: ["Print-ready table cards", "Tracks which spot works best"] },
  { icon: Users, title: "Member list", text: "Every guest in one place, with birthdays, favorite dishes and visit counts.", points: ["CSV import and export", "Groups like locals, visitors and regulars"] },
  { icon: BarChart3, title: "Simple numbers", text: "See what is working at a glance. No confusing charts or jargon.", points: ["Clicks and redemptions", "Member revenue"] },
  { icon: Rocket, title: "Easy setup", text: "Pick your reward, print your cards and train the 10-second ask.", points: ["30-day launch checklist", "Step-by-step field guide"] },
];

const research = [
  { stat: "7%", text: "of a restaurant's guests can drive up to 50% of its order volume.", source: "Toast, 2026", href: SOURCES.toastStats },
  { stat: "95%", text: "is the rate at which guests return after their fourth visit.", source: "Paytronix 2026 Loyalty Report, via Restaurant Dive", href: SOURCES.paytronix },
  { stat: "86%", text: "of email-marketing orders on Toast came from repeat guests in the first quarter of 2026.", source: "Toast, 2026", href: SOURCES.toastLoyalty },
  { stat: "48%", text: "of diners say being remembered by name or usual order makes them feel most valued.", source: "Toast, 2026", href: SOURCES.toastStats },
];

const faqs = [
  { q: "Do I need any technical skills?", a: "No. If you can send an email, you can run your club. The app gives you a sign-up page, a QR code to print, ready-made message drafts and a 30-day checklist." },
  { q: "How do guests join?", a: "They scan the QR code on a table card and fill in a short form on their phone. Guests who prefer paper can fill in a card, and your staff types it in later." },
  { q: "How does the app know a guest came back?", a: "Your staff looks the guest up on the Check In screen and taps Log a Visit. There is no connection to your point-of-sale system yet, so visits are logged by hand." },
  { q: "What if I already have guest emails in a spreadsheet?", a: "You can import a CSV file. Only import guests who gave you permission to contact them. Texting needs written consent from each guest." },
  { q: "Are texts and emails legal to send?", a: "The sign-up form asks each guest for permission, records it, adds an unsubscribe link to every email and honors STOP replies to texts. This is general information, not legal advice. Have your attorney review your form and text program before you launch." },
  { q: "Can I cancel anytime?", a: "Yes. Plans are month to month, and you can export your member list at any time." },
  { q: "Is my guest list private?", a: "Yes. Each restaurant's list is only visible to that restaurant's login. We do not share or sell guest contacts." },
];

function GuideSignup() {
  const form = useForm<LeadInput>({ resolver: zodResolver(leadSchema), defaultValues: { email: "", restaurantName: "" } });
  const submit = useMutation({ mutationFn: (v: LeadInput) => api("POST", "/api/leads", v) });

  return (
    <section id="guide" className="scroll-mt-20 bg-slate-50 px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-5xl items-center gap-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 md:grid-cols-[220px_1fr]">
        <img src="/guide-cover.png" alt="Cover of the field guide Unleash the Power of Repeat Business" width={220} height={335} className="mx-auto w-44 rounded-lg shadow-lg md:w-full" />
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
            <BookOpen className="h-3.5 w-3.5" aria-hidden />
            FREE FIELD GUIDE
          </p>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Unleash the Power of Repeat Business</h2>
          <p className="mt-2 text-slate-600">How a Taste Makers Club can increase your restaurant sales. By Emanuel Rose.</p>
          <ul className="mt-5 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
            {["How to build your list, step by step", "A four-month content calendar", "The four numbers to track each month", "How to stay compliant with text and email rules"].map((t) => (
              <li key={t} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                {t}
              </li>
            ))}
          </ul>

          {submit.isSuccess ? (
            <div role="status" className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <p className="font-semibold text-emerald-900">Thank you. Your guide is ready.</p>
              <LinkButton href="/guide" className="mt-3">
                Read the Field Guide
                <ArrowRight className="h-4 w-4" aria-hidden />
              </LinkButton>
            </div>
          ) : (
            <form onSubmit={form.handleSubmit((v) => submit.mutate(v))} noValidate className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
              <Field label="Email" required error={form.formState.errors.email?.message}>
                {(p) => <Input type="email" autoComplete="email" placeholder="you@yourrestaurant.com" {...p} {...form.register("email")} />}
              </Field>
              <Field label="Restaurant name" error={form.formState.errors.restaurantName?.message}>
                {(p) => <Input autoComplete="organization" {...p} {...form.register("restaurantName")} />}
              </Field>
              <Button type="submit" loading={submit.isPending} className="sm:mt-[26px]">
                Get the Free Guide
              </Button>
              {submit.isError && (
                <p role="alert" className="text-sm text-red-700 sm:col-span-3">
                  {errorMessage(submit.error)}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function HeroPhoto({ className }: { className: string }) {
  return (
    <img
      src="/hero-restaurant.jpg"
      alt="Three women laughing and sharing a meal at a restaurant table"
      width={1200}
      height={900}
      className={`w-full rounded-2xl object-cover object-[center_35%] shadow-xl ${className}`}
    />
  );
}

const restaurantTypes: [typeof Coffee, string][] = [
  [UtensilsCrossed, "Full-service dining"],
  [Coffee, "Cafes and bakeries"],
  [Wine, "Bars and breweries"],
  [Pizza, "Pizzerias"],
  [Truck, "Food trucks"],
];

export default function Landing() {
  return (
    <PublicLayout>
      {/* Promo banner */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-center text-sm font-medium text-white">
        New: the free field guide for restaurant owners, Unleash the Power of Repeat Business.{" "}
        <a href="#guide" className="font-semibold underline underline-offset-2">
          Get your copy
        </a>
      </div>

      {/* Hero */}
      <section className="bg-gradient-to-b from-blue-50/70 to-white px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
          <div>
            {/* On phones and tablets the photo sits above the headline so it shows without scrolling. */}
            <HeroPhoto className="mb-6 aspect-[16/9] lg:hidden" />
            <p className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden />
              Built only for restaurants
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Turn One-Time Guests Into <span className="text-blue-600">Loyal Regulars</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
              The simple email and text club for restaurants. Collect guest contacts with a QR code, bring them back with offers, and reward the fourth visit.{" "}
              <strong className="font-semibold text-slate-900">No technical skills needed.</strong>
            </p>
            <ul className="mt-6 space-y-3 text-slate-700">
              {[
                "Capture names, birthdays and favorite dishes with a QR code on every table",
                "Welcome, birthday and fourth-visit messages that run on their own",
                "Measure visits and redemptions, not just opens",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/register" size="lg">
                Start Free 14-Day Trial
                <ArrowRight className="h-5 w-5" aria-hidden />
              </LinkButton>
              <DemoButton />
            </div>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-500">
              {["No credit card required", "Set up in minutes", "Cancel anytime"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <HeroPhoto className="hidden aspect-[3/2] lg:block" />
            <div className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-xl lg:mx-8 lg:-mt-12">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-slate-900">Tuesday members-only offer</p>
                <span className="whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Sample data</span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
                {[
                  ["89", "Emails delivered", "text-blue-600"],
                  ["10.1%", "Clicked", "text-emerald-600"],
                  ["8", "Offers redeemed", "text-purple-600"],
                ].map(([value, label, color]) => (
                  <div key={label} className="flex flex-col-reverse rounded-xl bg-slate-50 px-2 py-3">
                    <dt className="mt-1 text-xs text-slate-600">{label}</dt>
                    <dd className={`text-2xl font-bold ${color}`}>{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-slate-500">An example of the campaign results screen. Your numbers will differ.</p>
            </div>
            <figure className="mt-4 px-4 text-center sm:px-8">
              <blockquote className="font-semibold leading-7 text-slate-900">Guests return at a 95% rate after their fourth visit.</blockquote>
              <figcaption className="mt-1 text-sm text-slate-500">
                <Cite href={SOURCES.paytronix}>Paytronix 2026 Loyalty Report, as covered by Restaurant Dive</Cite>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* Restaurant types */}
      <section className="border-y border-slate-200 bg-white px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-6xl text-center">
          <p className="text-sm text-slate-500">Made for every kind of restaurant</p>
          <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-medium text-slate-600">
            {restaurantTypes.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-slate-400" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Problem */}
      <section className="bg-slate-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <SectionHeading eyebrow="Sound Familiar?" title="You're Losing Guests Every Day" sub="Without a way to stay in touch, your best guests forget about you." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2">
            {problems.map((p) => (
              <div key={p.title} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                  <p.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-900">{p.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{p.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <p className="text-lg text-slate-700">
              <strong className="font-semibold text-slate-900">There is a better way.</strong> Your best marketing list is already eating in your dining room.
            </p>
            <a href="#how-it-works" className="mt-5 inline-flex h-12 items-center gap-2 rounded-lg bg-blue-600 px-6 font-semibold text-white shadow-sm hover:bg-blue-700">
              See How It Works
              <ArrowRight className="h-5 w-5" aria-hidden />
            </a>
          </div>
        </div>
      </section>

      {/* Three steps */}
      <section id="how-it-works" className="scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="The Solution" title="Three Simple Steps to More Regulars" sub="Building the list is a staff habit, not a software project." />
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <span className="absolute -top-4 left-6 flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white shadow" aria-hidden>
                  {i + 1}
                </span>
                <span className="mt-3 flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <s.icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{s.text}</p>
                <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{s.note}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 text-center">
            <LinkButton href="/register" size="lg">
              Start Your Free Trial Now
              <ArrowRight className="h-5 w-5" aria-hidden />
            </LinkButton>
          </div>
        </div>
      </section>

      <GuideSignup />

      {/* Features */}
      <section id="features" className="scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading title="Everything You Need. Nothing You Don't." sub="Built for restaurant owners and managers, not marketing experts." />
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <f.icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{f.text}</p>
                <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
                  {f.points.map((pt) => (
                    <li key={pt} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Research in place of testimonials */}
      <section className="bg-slate-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="What the research says" title="Repeat Guests Are Not a Bonus. They Are the Business." sub="Published industry figures, with links so you can check each one." />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              { icon: Zap, title: "Membership changes behavior", text: "Enrolling a guest in a loyalty program moved their return rate from a 7% baseline to nearly 30%.", source: "Toast, 2026", href: SOURCES.toastLoyalty },
              { icon: Users, title: "Keep rewards easy", text: "More than half of diners in a 2026 survey said they left a loyalty program because rewards were too hard to earn or not worth the effort.", source: "Toast, 2026", href: SOURCES.toastLoyalty },
              { icon: Sparkles, title: "Diners want to be known", text: "Only 20% of U.S. adults surveyed said they consistently get a personalized restaurant experience.", source: "Toast, 2026", href: SOURCES.toastStats },
            ].map((c) => (
              <figure key={c.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                  <c.icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 font-semibold text-slate-900">{c.title}</h3>
                <blockquote className="mt-2 text-sm leading-6 text-slate-600">{c.text}</blockquote>
                <figcaption className="mt-3 text-xs text-slate-500">
                  Source: <Cite href={c.href}>{c.source}</Cite>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-12 max-w-6xl rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-10 text-white">
          <ul className="grid gap-8 text-center sm:grid-cols-2 lg:grid-cols-4">
            {research.map((r) => (
              <li key={r.stat}>
                <p className="text-4xl font-bold">{r.stat}</p>
                <p className="mx-auto mt-2 max-w-[15rem] text-sm leading-5 text-blue-50">{r.text}</p>
                <p className="mt-2 text-xs text-blue-100">
                  <a href={r.href} target="_blank" rel="noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-white">
                    {r.source}
                  </a>
                </p>
              </li>
            ))}
          </ul>
        </div>
        <p className="mx-auto mt-4 max-w-6xl text-center text-xs text-slate-500">
          These are published industry figures, not results from this app. Full sources are in the{" "}
          <a href="/guide" className="underline underline-offset-2">
            field guide
          </a>
          .
        </p>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="Simple Pricing" title="One Simple Price. Scale as You Grow." sub="Plans start at $49 a month, based on the number of locations you run." />
          <div className="mt-14">
            <PlanCards />
          </div>
          <p className="mt-8 text-center text-sm text-slate-600">
            All plans include a 14-day free trial. No credit card required to start.{" "}
            <a href="/pricing" className="font-medium text-blue-700 underline underline-offset-2">
              Compare all plan features
            </a>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 bg-slate-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <SectionHeading title="Frequently Asked Questions" sub="Everything you need to know to get started." />
          <Accordion.Root type="single" collapsible className="mt-10 space-y-3">
            {faqs.map((f, i) => (
              <Accordion.Item key={f.q} value={`item-${i}`} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <Accordion.Header>
                  <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-slate-900 hover:bg-slate-50">
                    {f.q}
                    <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                  <p className="px-5 pb-5 text-sm leading-6 text-slate-600">{f.a}</p>
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
          <p className="mt-8 text-center text-sm text-slate-600">
            Still have questions?{" "}
            <a href="https://bookme.name/strategicE/lite" target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline underline-offset-2">
              Book a call
            </a>
          </p>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-20 text-center text-white sm:px-6">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Own the List, and You Own the Relationship</h2>
          <p className="mt-4 text-lg text-blue-50">Start your Taste Makers Club today. Pick your reward, print your table cards and welcome your first members this week.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <LinkButton href="/register" size="lg" variant="secondary" className="border-transparent text-blue-700">
              Start Free 14-Day Trial
              <ArrowRight className="h-5 w-5" aria-hidden />
            </LinkButton>
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-blue-50">
            {["No credit card required", "Set up in minutes", "Cancel anytime"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="h-4 w-4" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </PublicLayout>
  );
}
