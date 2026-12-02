import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Link } from "wouter";
import { Check, Copy, Lightbulb, Pencil, QrCode, Trash2, Trophy, UserPlus, Users } from "lucide-react";
import { staffSchema, type Staff } from "@shared/schema";
import { staffScript } from "@shared/content";
import { api, refreshAll, useMe } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, ErrorState, Field, Input, Loading, Modal, Notice, PageHeader, errorMessage, useToast } from "@/components/ui";

type StaffRow = Staff & { weekSignups: number; allTimeSignups: number };
type TeamResponse = { staff: StaffRow[]; weekTotal: number; weekUnassigned: number; weeklyGoal: number };
type StaffForm = z.infer<typeof staffSchema>;

const TIPS = [
  { title: "Put the ask everywhere guests pause", text: "The host stand, tables, the check presenter, the bar, takeout bags and your online ordering page." },
  { title: "Enter paper cards within 24 hours", text: "A card left in a drawer is a guest you lost." },
  { title: "Friendly beats pushy", text: "A warm ask from a server the guest likes is the best sign-up tool you have." },
  { title: "Post sign-ups by shift", text: "Share the numbers with the team each shift and celebrate the top server." },
];

function StaffFormModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: StaffRow | null }) {
  const toast = useToast();
  const form = useForm<StaffForm>({
    resolver: zodResolver(staffSchema),
    values: { name: editing?.name ?? "", role: editing?.role ?? "", active: editing?.active ?? true },
  });
  const save = useMutation({
    mutationFn: (values: StaffForm) => (editing ? api("PATCH", `/api/staff/${editing.id}`, values) : api("POST", "/api/staff", values)),
    onSuccess: () => {
      toast(editing ? "Team member saved" : "Team member added");
      refreshAll();
      form.reset();
      onClose();
    },
  });
  const close = () => {
    save.reset();
    form.reset();
    onClose();
  };
  return (
    <Modal open={open} onClose={close} title={editing ? `Edit ${editing.name}` : "Add a team member"} description="Add everyone who asks guests to join: servers, hosts and bartenders.">
      <form noValidate onSubmit={form.handleSubmit((values) => save.mutate(values))} className="space-y-4">
        <Field label="Name" required error={form.formState.errors.name?.message}>
          {(p) => <Input {...p} autoComplete="off" {...form.register("name")} />}
        </Field>
        <Field label="Role" hint="For example: server, host or bartender" error={form.formState.errors.role?.message}>
          {(p) => <Input {...p} autoComplete="off" {...form.register("role")} />}
        </Field>
        {editing && <Checkbox label="Active. Untick when someone leaves the team. Their past sign-ups are kept." {...form.register("active")} />}
        {save.isError && <Notice tone="red">{errorMessage(save.error)}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {editing ? "Save changes" : "Add team member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Team() {
  const me = useMe();
  const restaurant = me.data?.restaurant;
  const toast = useToast();
  const team = useQuery<TeamResponse>({ queryKey: ["/api/staff"] });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [deleting, setDeleting] = useState<StaffRow | null>(null);
  const [copied, setCopied] = useState(false);

  const toggleActive = useMutation({
    mutationFn: (s: StaffRow) => api("PATCH", `/api/staff/${s.id}`, { name: s.name, role: s.role ?? "", active: !s.active }),
    onSuccess: (_data, s) => {
      toast(s.active ? `${s.name} marked as inactive` : `${s.name} is active again`);
      refreshAll();
    },
    onError: (err) => toast(errorMessage(err), "error"),
  });
  const remove = useMutation({
    mutationFn: (s: StaffRow) => api("DELETE", `/api/staff/${s.id}`),
    onSuccess: (_data, s) => {
      toast(`${s.name} removed`);
      setDeleting(null);
      refreshAll();
    },
  });

  if (!restaurant) return <Loading />;

  const script = staffScript(restaurant.clubName, restaurant.welcomeReward);
  const copyScript = async () => {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast("Could not copy. Select the text and copy it by hand.", "error");
    }
  };

  const data = team.data;
  const ranked = data ? [...data.staff].sort((a, b) => Number(b.active) - Number(a.active) || b.weekSignups - a.weekSignups || b.allTimeSignups - a.allTimeSignups) : [];
  const topScore = Math.max(0, ...ranked.filter((s) => s.active).map((s) => s.weekSignups));
  const goal = data?.weeklyGoal ?? restaurant.weeklySignupGoal;
  const weekTotal = data?.weekTotal ?? 0;
  const progress = goal > 0 ? Math.min(100, Math.round((weekTotal / goal) * 100)) : 0;
  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Team sign-ups"
        description="Building the list is a staff habit, not a software project. Give your team the words, set a weekly goal and celebrate who signs up the most guests."
        action={
          <Button onClick={openAdd}>
            <UserPlus className="h-4 w-4" aria-hidden />
            Add team member
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 p-6 text-white shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-100">The 10-second ask</p>
          <blockquote className="mt-3 text-xl font-semibold leading-8 sm:text-2xl sm:leading-9">"{script}"</blockquote>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyScript}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:ring-white focus-visible:ring-offset-blue-600"
            >
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy script"}
            </button>
            <span className="text-sm text-blue-100" aria-live="polite">
              {copied ? "Paste it into your pre-shift notes." : "Share it at your next pre-shift meeting."}
            </span>
          </div>
        </div>

        <Card>
          <CardHeader title="This week's goal" description="The week starts on Monday." />
          <CardBody>
            {team.isLoading && <Loading />}
            {team.isError && <ErrorState error={team.error} onRetry={() => team.refetch()} />}
            {data && (
              <>
                <p className="text-3xl font-bold tracking-tight text-slate-900">
                  {weekTotal.toLocaleString()} <span className="text-base font-medium text-slate-600">of {goal.toLocaleString()} sign-ups</span>
                </p>
                <div
                  role="progressbar"
                  aria-label="Sign-ups toward this week's goal"
                  aria-valuemin={0}
                  aria-valuemax={goal}
                  aria-valuenow={Math.min(weekTotal, goal)}
                  className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100"
                >
                  <div className={cn("h-full rounded-full transition-all", weekTotal >= goal ? "bg-emerald-500" : "bg-blue-600")} style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {weekTotal >= goal ? "Goal reached. Tell the team." : `${(goal - weekTotal).toLocaleString()} more to reach the goal.`}
                  {data.weekUnassigned > 0 && ` ${data.weekUnassigned.toLocaleString()} sign-up${data.weekUnassigned === 1 ? "" : "s"} this week had no team member attached.`}
                </p>
                <p className="mt-3 text-sm">
                  <Link href="/settings" className="font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900">
                    Change the weekly goal in Settings
                  </Link>
                </p>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Leaderboard" description="Sign-ups each team member brought in this week, and since they started." />
        {team.isLoading && <Loading label="Loading team" />}
        {team.isError && <ErrorState error={team.error} onRetry={() => team.refetch()} />}
        {data && ranked.length === 0 && (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No team members yet"
            action={
              <Button onClick={openAdd}>
                <UserPlus className="h-4 w-4" aria-hidden />
                Add your first team member
              </Button>
            }
          >
            Add your servers, hosts and bartenders so each sign-up can be credited to the person who asked.
          </EmptyState>
        )}
        {data && ranked.length > 0 && (
          <ol className="divide-y divide-slate-100">
            {ranked.map((s, index) => {
              const leader = s.active && topScore > 0 && s.weekSignups === topScore;
              return (
                <li key={s.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4", leader && "bg-amber-50")}>
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                      leader ? "bg-amber-400 text-amber-950" : "bg-slate-100 text-slate-600",
                    )}
                    aria-hidden
                  >
                    {leader ? <Trophy className="h-4 w-4" /> : index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {s.name}
                      {leader && <Badge tone="amber">Leading this week</Badge>}
                      {!s.active && <Badge>Inactive</Badge>}
                    </p>
                    <p className="text-sm text-slate-500">{s.role || "No role set"}</p>
                  </div>
                  <div className="flex gap-6 text-right">
                    <div>
                      <p className="text-xl font-bold text-slate-900">{s.weekSignups.toLocaleString()}</p>
                      <p className="text-xs text-slate-500">this week</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-slate-900">{s.allTimeSignups.toLocaleString()}</p>
                      <p className="text-xs text-slate-500">all time</p>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditing(s);
                        setFormOpen(true);
                      }}
                      aria-label={`Edit ${s.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Edit
                    </Button>
                    <Button variant="secondary" size="sm" loading={toggleActive.isPending && toggleActive.variables?.id === s.id} onClick={() => toggleActive.mutate(s)}>
                      {s.active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      Delete
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Notice tone="blue" title="Give each server their own QR link">
          <p>When a guest scans a server's own code, the sign-up is credited to that server automatically.</p>
          <Link href="/qr-code" className="mt-2 inline-flex items-center gap-1.5 font-semibold underline underline-offset-2">
            <QrCode className="h-4 w-4" aria-hidden />
            Make QR codes
          </Link>
        </Notice>

        <Card>
          <CardHeader title="Habits that grow the list" description="From the field guide." />
          <CardBody>
            <ul className="space-y-4">
              {TIPS.map((tip) => (
                <li key={tip.title} className="flex gap-3">
                  <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{tip.title}</p>
                    <p className="text-sm leading-6 text-slate-600">{tip.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>

      <StaffFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />

      <Modal
        open={deleting !== null}
        onClose={() => {
          remove.reset();
          setDeleting(null);
        }}
        title={deleting ? `Delete ${deleting.name}?` : "Delete team member"}
      >
        <p className="text-sm leading-6 text-slate-700">
          The guests they signed up stay on your member list, but will no longer be credited to them. If they have only left the team, deactivate them instead to keep their history.
        </p>
        {remove.isError && (
          <Notice tone="red" className="mt-3">
            {errorMessage(remove.error)}
          </Notice>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              remove.reset();
              setDeleting(null);
            }}
          >
            Keep
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting)}>
            Yes, delete
          </Button>
        </div>
      </Modal>
    </>
  );
}
