import { Check } from "lucide-react";
import { PublicLayout } from "@/components/PublicLayout";
import { PlanCards } from "@/components/PlanCards";
import { LinkButton } from "@/components/ui";

const included = [
  "QR code sign-up page and printable table cards",
  "Member list with birthdays, favorite dishes and visit counts",
  "Email and text campaigns to the guests who gave permission",
  "Welcome, birthday and visit-reward messages that run on their own",
  "Reward codes your staff can redeem in two taps",
  "The four numbers: list growth, clicks, redemptions and member revenue",
  "CSV import and export of your member list",
  "Built-in consent wording, unsubscribe links and STOP handling",
];

export default function Pricing() {
  return (
    <PublicLayout>
      <section className="bg-slate-50 px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">Simple Pricing</p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900">One simple price. Scale as you grow.</h1>
            <p className="mt-4 text-lg text-slate-600">Pick the plan that fits the number of locations you run. Every plan starts with a 14-day free trial.</p>
          </div>
          <div className="mt-14">
            <PlanCards />
          </div>
          <p className="mt-8 text-center text-sm text-slate-600">All plans include a 14-day free trial. No credit card required to start.</p>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900">Every plan includes</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {included.map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-6 text-slate-700">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-8 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
            Text messages are delivered through Twilio and emails through an email delivery service. Those services bill their own usage fees, which are not included in the plan price.
          </p>
          <div className="mt-10 text-center">
            <LinkButton href="/register" size="lg">
              Start Free 14-Day Trial
            </LinkButton>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
