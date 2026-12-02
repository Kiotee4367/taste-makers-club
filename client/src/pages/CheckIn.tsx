import { useEffect, useState, type FormEvent, type SyntheticEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Cake, CheckCircle2, Gift, Search, Ticket, Flag, UtensilsCrossed, X } from "lucide-react";
import type { Member, Restaurant, Reward, Staff, Visit } from "@shared/schema";
import { ApiError, api, refreshAll, useMe } from "@/lib/api";
import { birthdayLabel, formatPhone, fullName, shortDate } from "@/lib/utils";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Field, Input, Loading, Notice, PageHeader, Select, errorMessage, useToast } from "@/components/ui";

type MembersResponse = { items: Member[]; total: number };
type MemberDetail = { member: Member; visits: Visit[]; rewards: Reward[] };
type StaffResponse = { staff: Staff[] };
type VisitResult = { member: Member; reward: Reward | null };
type RewardLookup = { items: { reward: Reward; firstName: string; lastName: string | null }[] };

const REWARD_LABELS: Record<string, string> = { welcome: "Welcome reward", visit_goal: "Visit reward", birthday: "Birthday reward", offer: "Campaign offer" };

function isOpen(reward: Reward): boolean {
  return !reward.redeemedAt && (!reward.expiresAt || new Date(reward.expiresAt) >= new Date());
}

function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function useRedeem() {
  const toast = useToast();
  return useMutation({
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
}

/* ------------------------------ Guest card ------------------------------ */

function GuestCard({ id, restaurant, onClose }: { id: number; restaurant: Restaurant; onClose: () => void }) {
  const detail = useQuery<MemberDetail>({ queryKey: [`/api/members/${id}`] });
  const staffQuery = useQuery<StaffResponse>({ queryKey: ["/api/staff"] });
  const redeem = useRedeem();
  const [amount, setAmount] = useState("");
  const [staffId, setStaffId] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [visitError, setVisitError] = useState<string | null>(null);
  const [recent, setRecent] = useState(false);
  const [logged, setLogged] = useState<VisitResult | null>(null);

  const logVisit = useMutation({
    mutationFn: (force: boolean) =>
      api<VisitResult>("POST", `/api/members/${id}/visits`, {
        amount: amount.trim() === "" ? undefined : Number(amount),
        staffId: staffId ? Number(staffId) : undefined,
        force: force || undefined,
      }),
    onSuccess: (data) => {
      setLogged(data);
      setRecent(false);
      setAmount("");
      refreshAll();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "recent_visit") setRecent(true);
      else setVisitError(errorMessage(err));
    },
  });

  const submit = (event: SyntheticEvent, force = false) => {
    event.preventDefault();
    setVisitError(null);
    setAmountError(null);
    const value = Number(amount);
    if (amount.trim() !== "" && (Number.isNaN(value) || value < 0 || value > 100000)) {
      setAmountError("Enter the check total as a number, like 64.50");
      return;
    }
    setLogged(null);
    logVisit.mutate(force);
  };

  if (detail.isLoading) {
    return (
      <Card>
        <Loading label="Loading guest" />
      </Card>
    );
  }
  if (detail.isError) {
    return (
      <Card>
        <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
      </Card>
    );
  }
  if (!detail.data) return null;

  const { member, rewards } = detail.data;
  const goal = restaurant.visitGoal;
  const open = rewards.filter(isOpen);
  const left = Math.max(0, goal - member.visitCount);
  // Which visit is this guest on right now? A visit logged in the last 3 hours is today's visit.
  const visitedJustNow = member.lastVisitAt ? Date.now() - new Date(member.lastVisitAt).getTime() < 3 * 3_600_000 : false;
  const todayVisit = visitedJustNow ? Math.max(1, member.visitCount) : member.visitCount + 1;
  const activeStaff = (staffQuery.data?.staff ?? []).filter((s) => s.active);

  return (
    <Card>
      <CardHeader
        title={fullName(member)}
        description={[member.email, formatPhone(member.phone)].filter(Boolean).join("  |  ") || "No contact details"}
        action={
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden />
            Close
          </Button>
        }
      />
      <CardBody className="space-y-6">
        {todayVisit <= 3 && (
          <div className={`flex gap-3 rounded-lg border px-4 py-3 text-sm leading-6 ${todayVisit === 1 ? "border-red-200 bg-red-50 text-red-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}>
            <Flag className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <p>
              {todayVisit === 1 && (
                <>
                  <strong>First visit. Red napkin table.</strong> Send the manager over to ask how the meal was. Their welcome reward ({restaurant.welcomeReward}) brings them back for visit two.
                </>
              )}
              {todayVisit === 2 && (
                <>
                  <strong>Second visit.</strong> The manager hands over a card for visit three: {restaurant.returnReward}. The app backs it up with a message when you log this visit.
                </>
              )}
              {todayVisit === 3 && (
                <>
                  <strong>Third visit.</strong> One more great visit and coming back becomes a habit.
                </>
              )}
            </p>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <UtensilsCrossed className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <span>
              <span className="font-medium text-slate-900">Favorite dish:</span> {member.favoriteDish || "Not given"}
            </span>
          </p>
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <Cake className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <span>
              <span className="font-medium text-slate-900">Birthday:</span> {birthdayLabel(member.birthMonth, member.birthDay) || "Not given"}
            </span>
          </p>
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {member.visitCount} of {goal} visits
            </p>
            <p className="text-sm text-slate-600">
              {left === 0 ? "A regular. They reached the visit goal." : `${left} more visit${left === 1 ? "" : "s"} until ${restaurant.visitGoalReward}`}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Visits toward the visit reward"
            aria-valuemin={0}
            aria-valuemax={goal}
            aria-valuenow={Math.min(member.visitCount, goal)}
            className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100"
          >
            <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${Math.min(100, (member.visitCount / goal) * 100)}%` }} />
          </div>
          {member.lastVisitAt && <p className="mt-1.5 text-xs text-slate-500">Last visit: {shortDate(member.lastVisitAt)}</p>}
        </div>

        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Gift className="h-4 w-4 text-blue-600" aria-hidden />
            Rewards ready to use
          </h3>
          {open.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">No open rewards right now.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {open.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-emerald-900">{r.description}</p>
                    <p className="text-emerald-800">
                      {REWARD_LABELS[r.type] ?? "Reward"}, code <span className="font-mono font-semibold">{r.code}</span>
                      {r.expiresAt ? `, good until ${shortDate(r.expiresAt)}` : ""}
                    </p>
                  </div>
                  <Button size="sm" loading={redeem.isPending && redeem.variables === r.id} onClick={() => redeem.mutate(r.id)}>
                    Redeem
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form onSubmit={submit} noValidate className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Log a visit</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Check total (optional)" error={amountError ?? undefined} hint="Used to track member revenue">
              {(p) => <Input {...p} inputMode="decimal" placeholder="64.50" value={amount} onChange={(ev) => setAmount(ev.target.value)} />}
            </Field>
            <Field label="Served by (optional)">
              {(p) => (
                <Select {...p} value={staffId} onChange={(ev) => setStaffId(ev.target.value)}>
                  <option value="">Not sure</option>
                  {activeStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>

          {recent && (
            <Notice tone="amber" className="mt-3" title="A visit was already logged for this guest in the last 3 hours.">
              <p>If this is a second, separate visit, you can log it anyway.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" loading={logVisit.isPending} onClick={(ev) => submit(ev, true)}>
                  Log anyway
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setRecent(false)}>
                  Do not log
                </Button>
              </div>
            </Notice>
          )}
          {visitError && (
            <Notice tone="red" className="mt-3">
              {visitError}
            </Notice>
          )}
          {logged && (
            <Notice tone="green" className="mt-3" title={`Visit logged. That is visit ${logged.member.visitCount} for ${logged.member.firstName}.`}>
              {logged.reward ? (
                <p>
                  They just earned {logged.reward.description}. Reward code: <span className="font-mono text-base font-bold">{logged.reward.code}</span>
                  <br />
                  It now shows above under rewards ready to use. If your visit reward message is on, it was also sent to them.
                </p>
              ) : (
                <p>Thank them for coming back.</p>
              )}
            </Notice>
          )}

          {!recent && (
            <Button type="submit" className="mt-4 w-full sm:w-auto" loading={logVisit.isPending}>
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              Log a visit
            </Button>
          )}
        </form>
      </CardBody>
    </Card>
  );
}

/* ------------------------------ Redeem a code ------------------------------ */

function RedeemCode() {
  const [input, setInput] = useState("");
  const [code, setCode] = useState("");
  const redeem = useRedeem();
  const lookup = useQuery<RewardLookup>({ queryKey: [`/api/rewards?code=${encodeURIComponent(code)}`], enabled: code !== "" });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setCode(input.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""));
  };

  return (
    <Card>
      <CardHeader title="Redeem a code" description="A guest shows you a code from an email or text. Type it here." />
      <CardBody>
        <form onSubmit={submit} className="flex items-end gap-2">
          <Field label="Reward code" className="min-w-0 flex-1">
            {(p) => (
              <Input {...p} autoComplete="off" autoCapitalize="characters" placeholder="ABC123" className="font-mono uppercase" value={input} onChange={(ev) => setInput(ev.target.value)} />
            )}
          </Field>
          <Button type="submit" variant="secondary" disabled={input.trim() === ""}>
            <Ticket className="h-4 w-4" aria-hidden />
            Find
          </Button>
        </form>

        <div className="mt-4 space-y-3" aria-live="polite">
          {lookup.isLoading && <Loading label="Looking up code" />}
          {lookup.isError && <ErrorState error={lookup.error} onRetry={() => lookup.refetch()} />}
          {lookup.data && lookup.data.items.length === 0 && <Notice tone="amber">No reward found with the code {code}. Check the letters and numbers and try again.</Notice>}
          {lookup.data?.items.map(({ reward, firstName, lastName }) => {
            const expired = !reward.redeemedAt && reward.expiresAt && new Date(reward.expiresAt) < new Date();
            return (
              <div key={reward.id} className="rounded-lg border border-slate-200 p-4">
                <p className="text-base font-semibold text-slate-900">{reward.description}</p>
                <p className="mt-0.5 text-sm text-slate-600">
                  For {fullName({ firstName, lastName })}. {REWARD_LABELS[reward.type] ?? "Reward"}, issued {shortDate(reward.issuedAt)}.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {reward.redeemedAt ? (
                    <Badge tone="slate">Already used on {shortDate(reward.redeemedAt)}</Badge>
                  ) : expired ? (
                    <Badge tone="red">Expired on {shortDate(reward.expiresAt)}</Badge>
                  ) : (
                    <>
                      <Button loading={redeem.isPending && redeem.variables === reward.id} onClick={() => redeem.mutate(reward.id)}>
                        Redeem
                      </Button>
                      <span className="text-sm text-slate-600">{reward.expiresAt ? `Good until ${shortDate(reward.expiresAt)}` : "No expiry date"}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}

/* ------------------------------ Page ------------------------------ */

export default function CheckIn() {
  const me = useMe();
  const restaurant = me.data?.restaurant;
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const q = useDebounced(search.trim());
  const results = useQuery<MembersResponse>({ queryKey: [`/api/members?q=${encodeURIComponent(q)}`], enabled: q.length >= 2 });

  if (!restaurant) return <Loading />;

  return (
    <>
      <PageHeader
        title="Check in a guest"
        description={`Find a member, log their visit and redeem their rewards. Every visit counts toward visit ${restaurant.visitGoal}, when they earn ${restaurant.visitGoalReward}.`}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardBody>
              <Field label="Find a member" hint="Type at least 2 letters of a name, a phone number or an email">
                {(p) => (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" aria-hidden />
                    <Input
                      {...p}
                      type="search"
                      autoComplete="off"
                      className="h-12 pl-10 text-base"
                      placeholder="Name, phone or email"
                      value={search}
                      onChange={(ev) => {
                        setSearch(ev.target.value);
                        setSelectedId(null);
                      }}
                    />
                  </div>
                )}
              </Field>

              {selectedId === null && q.length >= 2 && (
                <div className="mt-3" aria-live="polite">
                  {results.isLoading && <Loading label="Searching" />}
                  {results.isError && <ErrorState error={results.error} onRetry={() => results.refetch()} />}
                  {results.data && results.data.items.length === 0 && (
                    <EmptyState title="No member found">Check the spelling. If they are new, invite them to scan your QR code to join.</EmptyState>
                  )}
                  {results.data && results.data.items.length > 0 && (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {results.data.items.slice(0, 8).map((m) => (
                        <li key={m.id}>
                          <button type="button" onClick={() => setSelectedId(m.id)} className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50">
                            <span className="min-w-0">
                              <span className="block font-semibold text-slate-900">{fullName(m)}</span>
                              <span className="block truncate text-sm text-slate-500">{[formatPhone(m.phone), m.email].filter(Boolean).join("  |  ")}</span>
                            </span>
                            <Badge tone={m.visitCount >= restaurant.visitGoal ? "green" : "slate"}>
                              {m.visitCount} visit{m.visitCount === 1 ? "" : "s"}
                            </Badge>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {results.data && results.data.total > 8 && <p className="mt-2 text-sm text-slate-500">Showing the first 8 matches. Keep typing to narrow it down.</p>}
                </div>
              )}
            </CardBody>
          </Card>

          {selectedId !== null && <GuestCard key={selectedId} id={selectedId} restaurant={restaurant} onClose={() => setSelectedId(null)} />}
        </div>

        <RedeemCode />
      </div>
    </>
  );
}
