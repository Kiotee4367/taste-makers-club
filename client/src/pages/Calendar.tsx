import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, CalendarPlus, Mail, MessageSquare, Share2 } from "lucide-react";
import type { Campaign } from "@shared/schema";
import { CALENDAR_ITEMS, CONTENT_CALENDAR } from "@shared/content";
import { api, refreshAll, useMe } from "@/lib/api";
import { shortDate } from "@/lib/utils";
import { Badge, Button, Card, CardBody, CardHeader, Checkbox, ErrorState, Field, Input, Loading, Notice, PageHeader, errorMessage, useToast } from "@/components/ui";

type CampaignRow = Campaign & { delivered: number; failed: number; clicked: number; redeemed: number };

const THEMES = new Map(CALENDAR_ITEMS.map((item) => [item.key, item.theme]));
const ORDER = new Map(CALENDAR_ITEMS.map((item, index) => [item.key, index]));

function nextMonday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function ChannelBadge({ channel }: { channel: string }) {
  if (channel === "email") {
    return (
      <Badge tone="blue">
        <Mail className="h-3 w-3" aria-hidden />
        Email
      </Badge>
    );
  }
  if (channel === "sms") {
    return (
      <Badge tone="purple">
        <MessageSquare className="h-3 w-3" aria-hidden />
        Text
      </Badge>
    );
  }
  return (
    <Badge tone="slate">
      <Share2 className="h-3 w-3" aria-hidden />
      Social
    </Badge>
  );
}

function StatusBadge({ item }: { item: CampaignRow }) {
  if (item.channel === "social") return item.status === "sent" ? <Badge tone="green">Posted</Badge> : <Badge>To do</Badge>;
  if (item.status === "sent") {
    return (
      <>
        <Badge tone="green">Sent</Badge>
        {item.simulated && <Badge tone="amber">Simulated</Badge>}
      </>
    );
  }
  if (item.status === "scheduled") return <Badge tone="amber">Scheduled</Badge>;
  if (item.status === "failed") return <Badge tone="red">Failed</Badge>;
  return <Badge>Draft</Badge>;
}

/** Start date plus a button. Used for the first load and to bring back deleted items. */
function LoadCalendar({ label, compact }: { label: string; compact?: boolean }) {
  const toast = useToast();
  const [startDate, setStartDate] = useState(nextMonday);
  const load = useMutation({
    mutationFn: () => api<{ added: number }>("POST", "/api/calendar/load", { startDate }),
    onSuccess: async (result) => {
      await refreshAll();
      toast(result.added > 0 ? `${result.added} drafts added to your calendar.` : "Your calendar already has every item.");
    },
  });
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        load.mutate();
      }}
      className={compact ? "flex flex-wrap items-end gap-3" : "mx-auto flex max-w-md flex-col gap-4"}
    >
      <Field label="Week one starts on" required hint={compact ? undefined : "Pick the Monday you want to begin. Every item gets a planned date from there."}>
        {(p) => <Input {...p} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={compact ? "w-44" : undefined} />}
      </Field>
      <Button type="submit" size={compact ? "md" : "lg"} variant={compact ? "secondary" : "primary"} loading={load.isPending} disabled={!startDate}>
        <CalendarPlus className="h-4 w-4" aria-hidden />
        {label}
      </Button>
      {load.isError && (
        <Notice tone="red" className="w-full">
          {errorMessage(load.error)}
        </Notice>
      )}
    </form>
  );
}

function SocialItem({ item, clubName, restaurantName }: { item: CampaignRow; clubName: string; restaurantName: string }) {
  const toast = useToast();
  // Tick the box right away, then confirm with the server.
  const [pending, setPending] = useState<boolean | null>(null);
  const posted = pending ?? item.status === "sent";
  const toggle = useMutation({
    mutationFn: (next: boolean) => api("POST", `/api/campaigns/${item.id}/posted`, { posted: next }),
    onMutate: (next) => setPending(next),
    onSuccess: async (_data, next) => {
      await refreshAll();
      toast(next ? "Marked as posted." : "Marked as not posted yet.");
    },
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: () => setPending(null),
  });
  const instruction = item.body.replace(/\{\{\s*club\s*\}\}/g, clubName).replace(/\{\{\s*restaurant\s*\}\}/g, restaurantName);
  return (
    <div className="mt-2">
      <p className="text-sm leading-6 text-slate-700">{instruction}</p>
      <Checkbox className="mt-2" label="Mark as posted" checked={posted} disabled={toggle.isPending} onChange={(e) => toggle.mutate(e.target.checked)} />
    </div>
  );
}

export default function Calendar() {
  const me = useMe();
  const campaigns = useQuery<CampaignRow[]>({ queryKey: ["/api/campaigns"] });

  const items = useMemo(
    () =>
      (campaigns.data ?? [])
        .filter((c) => c.calendarKey)
        .sort((a, b) => (ORDER.get(a.calendarKey!) ?? 999) - (ORDER.get(b.calendarKey!) ?? 999)),
    [campaigns.data],
  );
  const done = items.filter((c) => c.status === "sent").length;
  const clubName = me.data?.restaurant.clubName ?? "Taste Makers Club";
  const restaurantName = me.data?.restaurant.name ?? "your restaurant";

  return (
    <>
      <PageHeader
        title="Content calendar"
        description="Four months of ready-made emails, texts and social post ideas from the field guide. Each one is a draft you make your own."
      />

      {campaigns.isLoading ? (
        <Loading label="Loading your calendar" />
      ) : campaigns.isError ? (
        <ErrorState error={campaigns.error} onRetry={() => campaigns.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <CardBody className="py-10">
            <div className="mx-auto max-w-xl text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <CalendarDays className="h-6 w-6" aria-hidden />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Start with four months already planned</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                One click adds {CALENDAR_ITEMS.length} drafts: a weekly email, one or two texts a month, and a matching social post idea each week. Nothing is sent until you
                edit a draft and choose to send it.
              </p>
              <ul className="mt-4 space-y-1 text-left text-sm text-slate-700 sm:mx-auto sm:max-w-sm">
                {CONTENT_CALENDAR.map((m) => (
                  <li key={m.month}>
                    <span className="font-semibold">Month {m.month}:</span> {m.title}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6">
              <LoadCalendar label="Load the four-month calendar as drafts" />
            </div>
          </CardBody>
        </Card>
      ) : (
        <>
          <Card className="mb-6">
            <CardBody>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {done} of {items.length} done
                </p>
                <p className="text-sm text-slate-600">Sent emails and texts, plus social posts you marked as posted</p>
              </div>
              <div
                className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label="Calendar progress"
                aria-valuemin={0}
                aria-valuemax={items.length}
                aria-valuenow={done}
              >
                <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-700">
                <span className="font-semibold text-slate-900">Consistency beats volume.</span> Send one email a week and one or two texts a month. Your welcome, visit reward
                and birthday messages run on their own in{" "}
                <Link href="/automations" className="font-semibold text-blue-700 underline underline-offset-2">
                  Automated messages
                </Link>
                .
              </p>
            </CardBody>
          </Card>

          <div className="space-y-6">
            {CONTENT_CALENDAR.map((month) => {
              const monthItems = items.filter((c) => c.calendarMonth === month.month);
              if (monthItems.length === 0) return null;
              return (
                <Card key={month.month}>
                  <CardHeader
                    title={`Month ${month.month}: ${month.title}`}
                    description={`${monthItems.filter((c) => c.status === "sent").length} of ${monthItems.length} done`}
                  />
                  <div className="divide-y divide-slate-100">
                    {[1, 2, 3, 4].map((week) => {
                      const weekItems = monthItems.filter((c) => c.calendarWeek === week);
                      if (weekItems.length === 0) return null;
                      const theme = THEMES.get(weekItems[0].calendarKey!) ?? "";
                      const planned = weekItems.find((c) => c.scheduledAt)?.scheduledAt;
                      return (
                        <section key={week} className="px-5 py-4" aria-label={`Month ${month.month}, week ${week}`}>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <h3 className="text-sm font-semibold text-slate-900">
                              Week {week}: {theme}
                            </h3>
                            {planned && <p className="text-xs font-medium text-slate-500">Week of {shortDate(planned)}</p>}
                          </div>
                          <ul className="mt-3 space-y-3">
                            {weekItems.map((item) => (
                              <li key={item.id} className="rounded-lg border border-slate-200 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                                    <ChannelBadge channel={item.channel} />
                                    <span className="text-sm font-medium text-slate-900">{item.name}</span>
                                    <StatusBadge item={item} />
                                  </div>
                                  {item.channel !== "social" && (
                                    <Link
                                      href={`/campaigns?edit=${item.id}`}
                                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-blue-700 hover:bg-blue-50"
                                    >
                                      {item.status === "sent" ? "View" : "Customize and send"}
                                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                                    </Link>
                                  )}
                                </div>
                                {item.channel === "social" ? (
                                  <SocialItem item={item} clubName={clubName} restaurantName={restaurantName} />
                                ) : (
                                  <>
                                    {item.subject && <p className="mt-2 truncate text-sm text-slate-600">Subject: {item.subject}</p>}
                                    {item.status === "failed" && item.failureReason && <p className="mt-2 text-sm text-red-700">{item.failureReason}</p>}
                                  </>
                                )}
                              </li>
                            ))}
                          </ul>
                        </section>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>

          <Notice tone="blue" className="mt-6" title="About social posts">
            This app does not post to social media for you. Social items are reminders: post them yourself on your own accounts, then tick "Mark as posted". Anything in
            [brackets] in a draft is a placeholder to replace with your own details before sending.
          </Notice>

          {items.length < CALENDAR_ITEMS.length && (
            <Card className="mt-6">
              <CardHeader
                title="Bring back deleted items"
                description={`${CALENDAR_ITEMS.length - items.length} calendar ${CALENDAR_ITEMS.length - items.length === 1 ? "item is" : "items are"} missing. You can add them again as drafts.`}
              />
              <CardBody>
                <LoadCalendar label="Add the missing drafts" compact />
              </CardBody>
            </Card>
          )}
        </>
      )}
    </>
  );
}
