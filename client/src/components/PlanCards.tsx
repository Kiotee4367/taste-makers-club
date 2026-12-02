import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import type { PricingPlan } from "@shared/schema";
import { ErrorState, LinkButton, Loading } from "@/components/ui";
import { cn } from "@/lib/utils";

/** The three plans, read from the database so the landing page and pricing page always match. */
export function PlanCards() {
  const plans = useQuery<PricingPlan[]>({ queryKey: ["/api/plans"] });
  if (plans.isLoading) return <Loading label="Loading plans" />;
  if (plans.isError) return <ErrorState error={plans.error} onRetry={() => plans.refetch()} />;
  return (
    <div className="grid items-start gap-6 md:grid-cols-3">
      {plans.data!.map((plan) => (
        <div
          key={plan.slug}
          className={cn(
            "relative rounded-2xl border bg-white p-6 shadow-sm",
            plan.popular ? "border-2 border-blue-600 shadow-lg md:-mt-3" : "border-slate-200",
          )}
        >
          {plan.popular && (
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white">
              Most Popular
            </span>
          )}
          <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
          <p className="mt-3 flex items-baseline gap-1">
            <span className={cn("text-4xl font-bold tracking-tight", plan.popular ? "text-blue-600" : "text-slate-900")}>${plan.priceMonthly}</span>
            <span className="text-sm text-slate-500">/month</span>
          </p>
          <p className="mt-2 inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            Up to {plan.maxLocations} locations
          </p>
          <ul className="mt-5 space-y-3 text-sm text-slate-700">
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
              {plan.maxContacts.toLocaleString()} contacts
            </li>
            {plan.features.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
          <LinkButton href={`/register?plan=${plan.slug}`} variant={plan.popular ? "primary" : "secondary"} className="mt-6 w-full">
            Start Free Trial
          </LinkButton>
        </div>
      ))}
    </div>
  );
}
