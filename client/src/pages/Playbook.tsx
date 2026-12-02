import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { PLAYBOOK } from "@shared/content";
import { useMe } from "@/lib/api";
import { money } from "@/lib/utils";
import { Card, CardBody, CardHeader, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";

type Funnel = { funnel: { visits: number; n: number }[] };

export default function Playbook() {
  const me = useMe();
  const dash = useQuery<Funnel>({ queryKey: ["/api/dashboard"] });
  const r = me.data?.restaurant;
  if (!r) return <Loading />;

  const onVisit = (n: number) => dash.data?.funnel.find((f) => f.visits === n)?.n ?? 0;
  const priced = r.welcomeRewardCostCents !== null && r.returnRewardCostCents !== null;
  const total = (r.welcomeRewardCostCents ?? 0) + (r.returnRewardCostCents ?? 0);
  const ladder = [
    { when: "Visit one", what: "Guest joins the club at the table and gets", offer: r.welcomeReward, cost: r.welcomeRewardCostCents, earns: "Earns visit two" },
    { when: "Visit two", what: "Manager hands over a card, and the app sends", offer: r.returnReward, cost: r.returnRewardCostCents, earns: "Earns visit three" },
    ...(r.visitGoal > 2
      ? [{ when: `Visit ${r.visitGoal}`, what: "The app rewards the new regular with", offer: r.visitGoalReward, cost: null, earns: "Says thank you" }]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Three-visit playbook"
        description="Jon Taffer's red napkin method. Stop marketing for one visit and start marketing for three."
        action={<LinkButton href="/settings" variant="secondary">Edit offers and costs</LinkButton>}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="The math behind three visits" description="For guests who get a flawless experience each time" />
          <CardBody>
            <ul className="space-y-3">
              {PLAYBOOK.odds.map((o) => (
                <li key={o.after} className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <span className="text-sm text-slate-700">{o.after}</span>
                  <span className="text-right">
                    <span className="text-lg font-bold text-slate-900">{o.chance}</span>
                    <span className="block text-xs text-slate-500">{o.of}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-5 text-slate-500">
              These are Jon Taffer's figures from the field, not a published study. Source:{" "}
              <a href={PLAYBOOK.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {PLAYBOOK.sourceLabel}
              </a>
              .
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Where your members are now" description="Who needs extra attention on their next visit" />
          <CardBody>
            {dash.isLoading ? (
              <Loading />
            ) : (
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  ["On visit one", onVisit(1), "Red napkin"],
                  ["On visit two", onVisit(2), "Hand over the card"],
                  ["On visit three", onVisit(3), "One more to a habit"],
                ].map(([label, n, tip]) => (
                  <div key={label as string} className="flex flex-col-reverse rounded-xl bg-slate-50 px-2 py-4">
                    <dt className="mt-1 text-xs text-slate-600">
                      {label}
                      <span className="mt-0.5 block text-slate-500">{tip}</span>
                    </dt>
                    <dd className="text-3xl font-bold text-slate-900">{n}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-4 text-sm leading-6 text-slate-600">
              The Check In screen flags first-time guests so servers, managers and the kitchen know who they are.{" "}
              <Link href="/check-in" className="font-medium text-blue-700 hover:underline">
                Open Check In
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Your offers, step by step" description="Lead with free, not discounts. A free item brings guests back without training them to wait for the next deal." />
        <CardBody>
          <ol className="grid gap-4 md:grid-cols-3">
            {ladder.map((step, i) => (
              <li key={step.when} className="relative rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{step.when}</p>
                <p className="mt-2 text-sm leading-6 text-slate-600">{step.what}</p>
                <p className="font-semibold text-slate-900">{step.offer}</p>
                <p className="mt-3 flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    {step.earns}
                    {i < ladder.length - 1 && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
                  </span>
                  {i < 2 && <span className="text-slate-600">{step.cost !== null ? `Costs you ${money(step.cost, 2)}` : "Cost not set"}</span>}
                </p>
              </li>
            ))}
          </ol>
          {priced ? (
            <Notice tone="green" className="mt-5">
              <strong>It costs you about {money(total, 2)} to carry a new guest through three visits.</strong> For comparison, Taffer puts his own total at about $6, and says traditional media costs $40 to $80 for each new guest.
            </Notice>
          ) : (
            <Notice tone="amber" className="mt-5">
              Price every step before you launch. Add what each free item costs you in{" "}
              <Link href="/settings" className="font-semibold underline underline-offset-2">
                Settings
              </Link>{" "}
              and this page will add it up. Pick a high-margin item for each free offer.
            </Notice>
          )}
        </CardBody>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="How it works on the floor" />
          <CardBody>
            <ol className="space-y-4">
              {PLAYBOOK.floorSteps.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white" aria-hidden>
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{s.title}</p>
                    <p className="mt-0.5 text-sm leading-6 text-slate-600">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={`Connect it to your ${r.clubName}`} />
          <CardBody>
            <ul className="list-disc space-y-3 pl-5 text-sm leading-6 text-slate-700">
              <li>Invite every red-napkin table to join before the check arrives.</li>
              <li>Log each visit on the Check In screen so the team knows who is on visit one, two or three.</li>
              <li>The app backs up the handwritten card with a text or email. It never replaces the card.</li>
              <li>Pick a high-margin item for each free offer.</li>
            </ul>
            <LinkButton href="/automations" variant="secondary" className="mt-5 w-full">
              See the automated messages
            </LinkButton>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
