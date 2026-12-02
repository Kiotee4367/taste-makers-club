import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Cake, Gift, PartyPopper, Repeat, Tag, Trophy } from "lucide-react";
import type { Reward } from "@shared/schema";
import { api, refreshAll, useMe } from "@/lib/api";
import { cn, fullName, percent, shortDate } from "@/lib/utils";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageHeader, Stat, errorMessage, useToast } from "@/components/ui";

type RewardsResponse = {
  items: { reward: Reward; firstName: string; lastName: string | null }[];
  summary: { type: string; issued: number; redeemed: number }[];
};

const TYPES = [
  { type: "welcome", label: "Welcome rewards", short: "Welcome", icon: PartyPopper },
  { type: "return_visit", label: "Visit-three offers", short: "Visit-three offer", icon: Repeat },
  { type: "visit_goal", label: "Visit rewards", short: "Visit reward", icon: Trophy },
  { type: "birthday", label: "Birthday rewards", short: "Birthday", icon: Cake },
  { type: "offer", label: "Campaign offers", short: "Campaign offer", icon: Tag },
] as const;

const FILTERS = [
  { key: "", label: "All" },
  { key: "open", label: "Ready to use" },
  { key: "redeemed", label: "Used" },
] as const;

function statusOf(reward: Reward): "redeemed" | "expired" | "open" {
  if (reward.redeemedAt) return "redeemed";
  if (reward.expiresAt && new Date(reward.expiresAt) < new Date()) return "expired";
  return "open";
}

export default function Rewards() {
  const me = useMe();
  const restaurant = me.data?.restaurant;
  const toast = useToast();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("");
  const list = useQuery<RewardsResponse>({ queryKey: [filter ? `/api/rewards?status=${filter}` : "/api/rewards"], placeholderData: keepPreviousData });

  const redeem = useMutation({
    mutationFn: (rewardId: number) => api<Reward>("POST", `/api/rewards/${rewardId}/redeem`),
    onSuccess: () => {
      toast("Reward marked as used");
      refreshAll();
    },
    onError: (err) => {
      toast(errorMessage(err), "error");
      refreshAll();
    },
  });

  if (!restaurant) return <Loading />;
  const summary = new Map((list.data?.summary ?? []).map((s) => [s.type, s]));

  return (
    <>
      <PageHeader
        title="Rewards"
        description="Every reward your club has given out, and how many guests came in to use them. Redemptions are one of your four numbers: they count visits, not opens."
        action={
          <Link href="/check-in" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            <Gift className="h-4 w-4" aria-hidden />
            Redeem a code
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {TYPES.map(({ type, label, icon: Icon }) => {
          const s = summary.get(type);
          return (
            <Stat
              key={type}
              label={label}
              icon={<Icon className="h-5 w-5" aria-hidden />}
              value={list.data ? (s?.redeemed ?? 0).toLocaleString() : "..."}
              sub={
                list.data ? (
                  <>
                    used of {(s?.issued ?? 0).toLocaleString()} given out
                    <span className="block font-medium text-slate-900">{s?.issued ? `${percent(s.redeemed, s.issued, 0)} redemption rate` : "None given out yet"}</span>
                  </>
                ) : undefined
              }
            />
          );
        })}
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Your three club rewards"
          description="Keep rewards easy to earn. Your goal is the visit reward: design every offer around getting guests there."
          action={
            <Link href="/settings" className="text-sm font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900">
              Change rewards in Settings
            </Link>
          }
        />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">When a guest joins</dt>
              <dd className="mt-1 text-sm text-slate-900">{restaurant.welcomeReward}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">On visit {restaurant.visitGoal}</dt>
              <dd className="mt-1 text-sm text-slate-900">{restaurant.visitGoalReward}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">For their birthday month</dt>
              <dd className="mt-1 text-sm text-slate-900">{restaurant.birthdayReward}</dd>
            </div>
          </dl>
        </CardBody>
      </Card>

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Reward list</h2>
          <div role="group" aria-label="Filter rewards" className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn("rounded-md px-3 py-1.5 text-sm font-medium", filter === f.key ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900")}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {list.isLoading && <Loading label="Loading rewards" />}
        {list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
        {list.data && list.data.items.length === 0 && (
          <EmptyState icon={<Gift className="h-6 w-6" />} title={filter === "open" ? "No rewards waiting to be used" : filter === "redeemed" ? "No rewards used yet" : "No rewards yet"}>
            {filter === ""
              ? "Rewards appear here when a guest joins, reaches the visit goal, has a birthday coming up, or gets a campaign offer."
              : "Try a different filter to see other rewards."}
          </EmptyState>
        )}
        {list.data && list.data.items.length > 0 && (
          <>
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">Code</th>
                    <th scope="col" className="px-4 py-3">Guest</th>
                    <th scope="col" className="px-4 py-3">Reward</th>
                    <th scope="col" className="px-4 py-3">Given</th>
                    <th scope="col" className="px-4 py-3">Good until</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.data.items.map(({ reward, firstName, lastName }) => {
                    const status = statusOf(reward);
                    return (
                      <tr key={reward.id} className="align-top">
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-900">{reward.code}</td>
                        <td className="px-4 py-3 text-slate-900">{fullName({ firstName, lastName })}</td>
                        <td className="px-4 py-3">
                          <p className="text-slate-900">{reward.description}</p>
                          <p className="text-xs text-slate-500">{TYPES.find((t) => t.type === reward.type)?.short ?? "Reward"}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{shortDate(reward.issuedAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{reward.expiresAt ? shortDate(reward.expiresAt) : "No end date"}</td>
                        <td className="px-4 py-3">
                          {status === "redeemed" ? (
                            <Badge tone="green">Used {shortDate(reward.redeemedAt)}</Badge>
                          ) : status === "expired" ? (
                            <Badge tone="slate">Expired</Badge>
                          ) : (
                            <Badge tone="blue">Ready to use</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {status === "open" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={redeem.isPending && redeem.variables === reward.id}
                              onClick={() => redeem.mutate(reward.id)}
                              aria-label={`Redeem ${reward.code} for ${fullName({ firstName, lastName })}`}
                            >
                              Redeem
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
              Showing the {list.data.items.length === 100 ? "100 most recent rewards" : `${list.data.items.length} reward${list.data.items.length === 1 ? "" : "s"}`} for this filter. To find one
              guest's reward, use Check in a guest.
            </p>
          </>
        )}
      </Card>
    </>
  );
}
