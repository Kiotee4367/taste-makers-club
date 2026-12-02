import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowRight, CircleDollarSign, Gift, MousePointerClick, UserPlus } from "lucide-react";
import type { Campaign } from "@shared/schema";
import { BENCHMARKS, LAUNCH_CHECKLIST, SIGNUP_SOURCES } from "@shared/content";
import { api, refreshAll, useMe } from "@/lib/api";
import { cn, money, percent, shortDate } from "@/lib/utils";
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Input, LinkButton, Loading, Notice, PageHeader, Stat, errorMessage, useToast } from "@/components/ui";

type DashboardData = {
  members: { total: number; thisWeek: number; emailable: number; textable: number };
  weeklySignups: { week: string; n: number }[];
  weeklyGoal: number;
  clicks: { channel: string; automated: boolean; delivered: number; clicked: number }[];
  rewards: { issued: number; redeemed: number };
  revenue: { month: string; memberCents: number; memberVisits: number; totalCents: number | null };
  funnel: { visits: number; n: number }[];
  visitGoal: number;
  sources: { source: string; n: number }[];
  recentCampaigns: Campaign[];
  checklist: string[];
  integrations: { emailLive: boolean; smsLive: boolean };
};

/** Columns for the last eight weeks, with the weekly goal drawn as a line. */
function WeeklyChart({ data, goal }: { data: DashboardData["weeklySignups"]; goal: number }) {
  const top = Math.max(goal, ...data.map((d) => d.n), 1);
  const peak = Math.max(...data.map((d) => d.n));
  return (
    <div>
      <div className="relative flex h-44 items-end gap-2 border-b border-slate-200 pt-6" aria-hidden>
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-400" style={{ bottom: `${(goal / top) * 100}%` }}>
          <span className="absolute -top-5 right-0 bg-white pl-1 text-xs font-medium text-slate-600">Goal: {goal} a week</span>
        </div>
        {data.map((d, i) => {
          const last = i === data.length - 1;
          return (
            <div key={d.week} className="group relative flex h-full flex-1 items-end justify-center" title={`Week of ${shortDate(`${d.week}T12:00:00`)}: ${d.n} new members`}>
              {(last || (d.n === peak && d.n > 0)) && (
                <span className="absolute text-xs font-semibold text-slate-900" style={{ bottom: `calc(${(d.n / top) * 100}% + 4px)` }}>
                  {d.n}
                </span>
              )}
              <div
                className={cn("w-full max-w-[40px] rounded-t bg-blue-600 transition-opacity group-hover:opacity-80", !last && "opacity-60")}
                style={{ height: `${(d.n / top) * 100}%`, minHeight: d.n > 0 ? 2 : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-2 text-center text-[11px] text-slate-500" aria-hidden>
        {data.map((d) => (
          <span key={d.week} className="flex-1">
            {new Date(`${d.week}T12:00:00`).toLocaleDateString("en-US", { month: "numeric", day: "numeric" })}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>New members by week</caption>
        <thead>
          <tr>
            <th>Week of</th>
            <th>New members</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.week}>
              <td>{d.week}</td>
              <td>{d.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BarList({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-slate-700">
              {r.label}
              {r.note && <span className="ml-2 text-xs text-slate-500">{r.note}</span>}
            </span>
            <span className="font-semibold text-slate-900">{r.value}</span>
          </div>
          <div className="mt-1 h-2 rounded bg-slate-100">
            <div className="h-2 rounded bg-blue-600" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value > 0 ? 4 : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function SalesForm({ month, totalCents }: { month: string; totalCents: number | null }) {
  const toast = useToast();
  const [value, setValue] = useState(totalCents !== null ? String(totalCents / 100) : "");
  const save = useMutation({
    mutationFn: () => api("PUT", `/api/sales/${month}`, { total: value }),
    onSuccess: () => {
      toast("Sales saved");
      refreshAll();
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  return (
    <form
      className="mt-3 flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value !== "" && Number(value) >= 0) save.mutate();
      }}
    >
      <label className="flex-1 text-xs font-medium text-slate-600">
        Total sales this month ($)
        <Input type="number" min="0" step="1" inputMode="decimal" className="mt-1 h-9" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <Button type="submit" size="sm" variant="secondary" loading={save.isPending}>
        Save
      </Button>
    </form>
  );
}

export default function Dashboard() {
  const me = useMe();
  const toast = useToast();
  const dash = useQuery<DashboardData>({ queryKey: ["/api/dashboard"] });
  const saveChecklist = useMutation({
    mutationFn: (done: string[]) => api("PUT", "/api/restaurant/checklist", { done }),
    onSuccess: () => refreshAll(),
    onError: (e) => toast(errorMessage(e), "error"),
  });

  if (dash.isLoading) return <Loading />;
  if (dash.isError) return <ErrorState error={dash.error} onRetry={() => dash.refetch()} />;
  const d = dash.data!;
  const restaurant = me.data?.restaurant;

  const rate = (channel: string, automated: boolean) => {
    const row = d.clicks.find((c) => c.channel === channel && c.automated === automated);
    return row && row.delivered > 0 ? { text: percent(row.clicked, row.delivered), delivered: row.delivered } : null;
  };
  const emailRate = rate("email", false);
  const smsRate = rate("sms", false);
  const flowRate = rate("email", true);
  const done = new Set(d.checklist);
  const toggle = (id: string) => {
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    saveChecklist.mutate([...next]);
  };
  const goalLabel = `${d.visitGoal}+ visits`;
  const funnelRows = Array.from({ length: d.visitGoal }, (_, i) => i + 1).map((v) => ({
    label: v === d.visitGoal ? goalLabel : v === 1 ? "1 visit" : `${v} visits`,
    note: v === 1 ? "first-timers, red napkin" : v === d.visitGoal ? "regulars" : undefined,
    value: d.funnel.find((f) => f.visits === v)?.n ?? 0,
  }));
  const reached = funnelRows[funnelRows.length - 1].value;
  const visited = funnelRows.reduce((sum, r) => sum + r.value, 0);
  const sourceLabel = (key: string) => SIGNUP_SOURCES.find((s) => s.key === key)?.label ?? (key === "other" ? "Other or typed in" : key);
  const simulated = !d.integrations.emailLive || !d.integrations.smsLive;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your four numbers: list growth, click rate, redemptions and member revenue. Review them on the first Monday of each month."
        action={
          <>
            <LinkButton href="/check-in" variant="secondary">
              Check in a guest
            </LinkButton>
            <LinkButton href="/campaigns">New campaign</LinkButton>
          </>
        }
      />

      {restaurant?.isDemo ? (
        <Notice tone="amber" className="mb-6">
          Everything on this screen is made-up sample data for The Sample Kitchen. It shows how the screens work, not real results.
        </Notice>
      ) : (
        simulated && (
          <Notice tone="amber" className="mb-6">
            {!d.integrations.emailLive && !d.integrations.smsLive ? "Email and text delivery are" : !d.integrations.emailLive ? "Email delivery is" : "Text delivery is"} not connected yet, so those messages are simulated: saved in
            the app but not delivered to guests.{" "}
            <Link href="/integrations" className="font-semibold underline underline-offset-2">
              See how to connect
            </Link>
          </Notice>
        )
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="1. List growth"
          icon={<UserPlus className="h-5 w-5" aria-hidden />}
          value={d.members.thisWeek}
          sub={
            <>
              new members this week. Goal: {d.weeklyGoal}.
              <br />
              {d.members.total.toLocaleString()} members in total.
            </>
          }
        />
        <Stat
          label="2. Click rate"
          icon={<MousePointerClick className="h-5 w-5" aria-hidden />}
          value={emailRate?.text ?? "No sends yet"}
          sub={
            <>
              {emailRate ? "of campaign emails were clicked (last 30 days)." : "Send a campaign to see this."}
              <br />
              Texts: {smsRate?.text ?? "none yet"}
            </>
          }
        />
        <Stat
          label="3. Redemptions"
          icon={<Gift className="h-5 w-5" aria-hidden />}
          value={d.rewards.redeemed}
          sub={
            <>
              rewards and offers used in the last 30 days.
              <br />
              {d.rewards.issued} were given out.
            </>
          }
        />
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-slate-600">4. Member revenue</p>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <CircleDollarSign className="h-5 w-5" aria-hidden />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{money(d.revenue.memberCents)}</p>
          <p className="mt-1 text-sm text-slate-600">
            from {d.revenue.memberVisits} member visits this month
            {d.revenue.totalCents ? `. That is ${percent(d.revenue.memberCents, d.revenue.totalCents)} of all sales.` : "."}
          </p>
          <SalesForm month={d.revenue.month} totalCents={d.revenue.totalCents} />
        </Card>
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        Benchmarks for comparison: a good email campaign click rate is {BENCHMARKS.emailCampaignClickRate}%, a good text campaign click rate is {BENCHMARKS.smsCampaignClickRate}%, and automated emails reach{" "}
        {BENCHMARKS.emailFlowClickRate}%{flowRate ? ` (yours: ${flowRate.text})` : ""}. Source:{" "}
        <a href={BENCHMARKS.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {BENCHMARKS.source}
        </a>
        . Do not judge a campaign by opens. Measure visits.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="New members by week" description="The last eight weeks. Post sign-ups by shift and celebrate the top server." action={<LinkButton href="/team" variant="ghost" size="sm">Team</LinkButton>} />
          <CardBody>
            <WeeklyChart data={d.weeklySignups} goal={d.weeklyGoal} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={`The road to visit ${d.visitGoal}`}
            description="How many members are at each visit. Market to three visits, and the fourth takes care of itself."
            action={<LinkButton href="/playbook" variant="ghost" size="sm">Playbook</LinkButton>}
          />
          <CardBody>
            <BarList rows={funnelRows} />
            <p className="mt-4 text-sm text-slate-600">
              {visited > 0 ? `${percent(reached, visited, 0)} of members who have visited reached visit ${d.visitGoal}.` : "Log visits on the Check In screen to fill this in."}
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Your first 30 days" description={`${done.size} of ${LAUNCH_CHECKLIST.length} done`} />
          <CardBody>
            <ul className="space-y-3">
              {LAUNCH_CHECKLIST.map((item) => (
                <li key={item.id} className="flex items-start gap-3">
                  <input
                    id={`check-${item.id}`}
                    type="checkbox"
                    className="mt-0.5 h-5 w-5 shrink-0 rounded accent-blue-600"
                    checked={done.has(item.id)}
                    disabled={saveChecklist.isPending}
                    onChange={() => toggle(item.id)}
                  />
                  <div className="text-sm leading-6">
                    <label htmlFor={`check-${item.id}`} className={cn("text-slate-800", done.has(item.id) && "text-slate-500 line-through")}>
                      <span className="font-medium text-slate-500">Week {item.week}:</span> {item.text}
                    </label>{" "}
                    <Link href={item.href} className="inline-flex items-center gap-0.5 whitespace-nowrap font-medium text-blue-700 hover:underline">
                      Open <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Where members joined" description="Last 30 days, by QR code location" action={<LinkButton href="/qr-code" variant="ghost" size="sm">QR codes</LinkButton>} />
          <CardBody>
            {d.sources.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-600">No sign-ups in the last 30 days yet. Print your table cards to get started.</p>
            ) : (
              <BarList rows={d.sources.map((s) => ({ label: sourceLabel(s.source), value: s.n }))} />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent campaigns" action={<LinkButton href="/campaigns" variant="ghost" size="sm">View all</LinkButton>} />
          <CardBody>
            {d.recentCampaigns.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-600">No campaigns yet. Start with a members-only offer for your slowest night.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.recentCampaigns.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.channel === "sms" ? "Text" : "Email"}
                        {c.sentAt ? `, sent ${shortDate(c.sentAt)}` : ""}
                      </p>
                    </div>
                    <Badge tone={c.status === "sent" ? "green" : c.status === "failed" ? "red" : c.status === "scheduled" ? "blue" : "slate"}>
                      {c.status === "sent" && c.simulated ? "Sent (simulated)" : c.status[0].toUpperCase() + c.status.slice(1)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
