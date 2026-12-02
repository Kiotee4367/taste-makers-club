import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarClock, Eye, Mail, Megaphone, MessageSquare, Pencil, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { FREQUENCY_LABELS, campaignSchema, type Audience, type Campaign } from "@shared/schema";
import { AUDIENCE_PRESETS, MERGE_TAGS } from "@shared/content";
import { api, refreshAll, useMe } from "@/lib/api";
import { MONTHS, cn, dateTime, percent, shortDate } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Loading,
  Modal,
  Notice,
  PageHeader,
  Select,
  Textarea,
  errorMessage,
  useToast,
} from "@/components/ui";

type CampaignRow = Campaign & { delivered: number; failed: number; clicked: number; redeemed: number };
type IntegrationStatus = { demo: boolean; email: { live: boolean }; sms: { live: boolean }; postalAddressSet: boolean };
type AudienceCount = { matching: number; reachable: number };
type SendResult = { delivered: number; failed: number; simulated: boolean; error: string | null };

type Dialog =
  | { type: "edit"; campaign: CampaignRow | null }
  | { type: "view" | "send" | "schedule" | "delete"; campaign: CampaignRow };

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "scheduled", label: "Scheduled" },
  { key: "sent", label: "Sent" },
  { key: "failed", label: "Failed" },
] as const;
type StatusKey = (typeof STATUS_TABS)[number]["key"];

const PRESET_FIELDS = ["residency", "diningFrequency", "birthdayMonth", "visitsMin", "visitsMax"] as const;

function sameAudience(a: Audience, b: Audience): boolean {
  return PRESET_FIELDS.every((k) => a[k] === b[k]);
}

function presetKeyFor(audience: Audience, visitGoal: number): string {
  return AUDIENCE_PRESETS.find((p) => sameAudience(p.build(visitGoal), audience))?.key ?? "custom";
}

function customParts(a: Audience): string[] {
  const parts: string[] = [];
  if (a.residency) parts.push(a.residency === "local" ? "Locals" : "Visitors");
  if (a.diningFrequency) parts.push(FREQUENCY_LABELS[a.diningFrequency]);
  if (a.birthdayMonth) parts.push(`Birthdays in ${MONTHS[a.birthdayMonth - 1]}`);
  if (a.visitsMin !== undefined && a.visitsMax !== undefined) {
    parts.push(a.visitsMin === a.visitsMax ? `Exactly ${a.visitsMin} visits` : `${a.visitsMin} to ${a.visitsMax} visits`);
  } else if (a.visitsMin !== undefined) parts.push(`${a.visitsMin} or more visits`);
  else if (a.visitsMax !== undefined) parts.push(`${a.visitsMax} or fewer visits`);
  return parts;
}

function audienceSummary(audience: Audience, visitGoal: number): string {
  const key = presetKeyFor(audience, visitGoal);
  const preset = AUDIENCE_PRESETS.find((p) => p.key === key);
  let text = preset ? preset.label : customParts(audience).join(", ") || "All members";
  if (audience.favoriteDish) text += `, favorite dish contains "${audience.favoriteDish}"`;
  return text;
}

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ChannelBadge({ channel }: { channel: string }) {
  return channel === "email" ? (
    <Badge tone="blue">
      <Mail className="h-3 w-3" aria-hidden />
      Email
    </Badge>
  ) : (
    <Badge tone="purple">
      <MessageSquare className="h-3 w-3" aria-hidden />
      Text
    </Badge>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "sent") return <Badge tone="green">Sent</Badge>;
  if (status === "scheduled") return <Badge tone="amber">Scheduled</Badge>;
  if (status === "failed") return <Badge tone="red">Failed</Badge>;
  return <Badge>Draft</Badge>;
}

function whenLabel(c: CampaignRow): string {
  if (c.status === "sent" && c.sentAt) return `Sent ${dateTime(c.sentAt)}`;
  if (c.status === "scheduled" && c.scheduledAt) return `Goes out ${dateTime(c.scheduledAt)}`;
  if (c.scheduledAt) return `Planned for ${shortDate(c.scheduledAt)}`;
  return `Created ${shortDate(c.createdAt)}`;
}

function useAudienceCount(audience: Audience, channel: string) {
  return useQuery<AudienceCount>({
    queryKey: ["/api/audience/count", audience, channel],
    queryFn: () => api<AudienceCount>("POST", "/api/audience/count", { audience, channel }),
  });
}

/* ------------------------------ Editor ------------------------------ */

type FormValues = {
  name: string;
  channel: "email" | "sms";
  subject: string;
  body: string;
  offerText: string;
  offerValidDays: number | string;
};

function CampaignEditor({ campaign, visitGoal, onClose }: { campaign: CampaignRow | null; visitGoal: number; onClose: () => void }) {
  const toast = useToast();
  const original: Audience = campaign?.audience ?? {};
  const { favoriteDish: originalDish, ...originalBase } = original;
  const [presetKey, setPresetKey] = useState(() => presetKeyFor(original, visitGoal));
  const [dish, setDish] = useState(originalDish ?? "");
  const [dishForCount, setDishForCount] = useState(dish);
  const hadCustom = useRef(presetKeyFor(original, visitGoal) === "custom").current;

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(campaignSchema),
    defaultValues: {
      name: campaign?.name ?? "",
      channel: campaign?.channel === "sms" ? "sms" : "email",
      subject: campaign?.subject ?? "",
      body: campaign?.body ?? "",
      offerText: campaign?.offerText ?? "",
      offerValidDays: campaign?.offerValidDays ?? 14,
    },
  });
  const channel = watch("channel");
  const body = watch("body") ?? "";

  useEffect(() => {
    const timer = setTimeout(() => setDishForCount(dish), 350);
    return () => clearTimeout(timer);
  }, [dish]);

  const buildAudience = (dishText: string): Audience => {
    const base = presetKey === "custom" ? originalBase : (AUDIENCE_PRESETS.find((p) => p.key === presetKey)?.build(visitGoal) ?? {});
    const trimmed = dishText.trim();
    return trimmed ? { ...base, favoriteDish: trimmed } : base;
  };
  const count = useAudienceCount(buildAudience(dishForCount), channel);

  const bodyField = register("body");
  const bodyEl = useRef<HTMLTextAreaElement | null>(null);
  const insertTag = (tag: string) => {
    const el = bodyEl.current;
    const current = getValues("body") ?? "";
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    setValue("body", current.slice(0, start) + tag + current.slice(end), { shouldDirty: true });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + tag.length, start + tag.length);
    });
  };

  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        name: values.name,
        channel: values.channel,
        subject: values.channel === "email" ? values.subject : undefined,
        body: values.body,
        audience: buildAudience(dish),
        offerText: values.offerText,
        offerValidDays: values.offerValidDays,
        // Keep the planned date (for example from the content calendar).
        scheduledAt: campaign?.scheduledAt ? new Date(campaign.scheduledAt).toISOString() : undefined,
      };
      return campaign ? api("PATCH", `/api/campaigns/${campaign.id}`, payload) : api("POST", "/api/campaigns", payload);
    },
    onSuccess: async () => {
      await refreshAll();
      toast(campaign ? "Campaign saved as a draft." : "Draft created. Send it or schedule it when you are ready.");
      onClose();
    },
  });

  const preset = AUDIENCE_PRESETS.find((p) => p.key === presetKey);

  return (
    <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate className="space-y-4">
      {campaign?.status === "scheduled" && (
        <Notice tone="amber">This campaign is scheduled. Saving changes turns it back into a draft, so schedule it again afterward.</Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
        <Field label="Campaign name" required error={errors.name?.message} hint="Only you see this.">
          {(p) => <Input {...p} {...register("name")} placeholder="Tuesday members-only offer" />}
        </Field>
        <Field label="Send by" required>
          {(p) => (
            <Select {...p} {...register("channel")}>
              <option value="email">Email</option>
              <option value="sms">Text message</option>
            </Select>
          )}
        </Field>
      </div>

      {channel === "email" && (
        <Field label="Subject line" required error={errors.subject?.message}>
          {(p) => <Input {...p} {...register("subject")} placeholder="Members only: Tuesday at our place" />}
        </Field>
      )}

      <div>
        <Field
          label="Message"
          required
          error={errors.body?.message}
          hint={channel === "sms" ? `${body.length} of 480 characters. Short texts work best.` : "Write it like a note to a regular. Short and friendly."}
        >
          {(p) => (
            <Textarea
              {...p}
              {...bodyField}
              ref={(el) => {
                bodyField.ref(el);
                bodyEl.current = el;
              }}
              className={channel === "sms" ? "min-h-[110px]" : "min-h-[190px]"}
            />
          )}
        </Field>
        <div className="mt-2">
          <p className="text-xs font-medium text-slate-600">Tap to add a personal touch where your cursor is:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {MERGE_TAGS.map((t) => (
              <button
                key={t.tag}
                type="button"
                onClick={() => insertTag(t.tag)}
                title={`Adds ${t.tag}`}
                className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
              >
                {t.meaning}
              </button>
            ))}
          </div>
        </div>
      </div>

      <fieldset className="rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-900">Who gets it</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Audience" hint={presetKey === "custom" ? customParts(originalBase).join(", ") : preset?.help}>
            {(p) => (
              <Select {...p} value={presetKey} onChange={(e) => setPresetKey(e.target.value)}>
                {AUDIENCE_PRESETS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
                {hadCustom && <option value="custom">Custom audience (keep as is)</option>}
              </Select>
            )}
          </Field>
          <Field label="Favorite dish contains (optional)" hint='Example: "short rib" reaches the short rib regulars.'>
            {(p) => <Input {...p} value={dish} maxLength={80} onChange={(e) => setDish(e.target.value)} placeholder="short rib" />}
          </Field>
        </div>
        <p aria-live="polite" className="mt-3 text-sm font-medium text-slate-800">
          {count.isLoading
            ? "Counting members..."
            : count.isError
              ? "Could not count members right now."
              : count.data
                ? `${count.data.matching.toLocaleString()} ${count.data.matching === 1 ? "member matches" : "members match"}, ${count.data.reachable.toLocaleString()} ${count.data.reachable === 1 ? "has" : "have"} given permission for ${channel === "email" ? "email" : "texts"}.`
                : ""}
        </p>
      </fieldset>

      <fieldset className="rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-900">Offer (optional)</legend>
        <div className="grid gap-4 sm:grid-cols-[1fr_150px]">
          <Field
            label="What guests get"
            error={errors.offerText?.message}
            hint="Each guest gets a personal code to show their server. Add the offer and the offer link to your message with the buttons above."
          >
            {(p) => <Input {...p} {...register("offerText")} placeholder="a free appetizer with any entree" />}
          </Field>
          <Field label="Good for (days)" error={errors.offerValidDays?.message}>
            {(p) => <Input {...p} type="number" min={1} max={365} {...register("offerValidDays")} />}
          </Field>
        </div>
      </fieldset>

      {save.isError && (
        <Notice tone="red" title="Could not save">
          {errorMessage(save.error)}
        </Notice>
      )}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          Save draft
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------ Dialogs ------------------------------ */

function ViewCampaign({ campaign, visitGoal }: { campaign: CampaignRow; visitGoal: number }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <ChannelBadge channel={campaign.channel} />
        <StatusBadge status={campaign.status} />
        {campaign.simulated && <Badge tone="amber">Simulated</Badge>}
        <span className="text-slate-600">{whenLabel(campaign)}</span>
      </div>
      {campaign.subject && (
        <div>
          <p className="font-semibold text-slate-900">Subject</p>
          <p className="mt-1 text-slate-700">{campaign.subject}</p>
        </div>
      )}
      <div>
        <p className="font-semibold text-slate-900">Message</p>
        <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 leading-6 text-slate-700">{campaign.body}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="font-semibold text-slate-900">Audience</p>
          <p className="mt-1 text-slate-700">{audienceSummary(campaign.audience, visitGoal)}</p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Offer</p>
          <p className="mt-1 text-slate-700">{campaign.offerText ? `${campaign.offerText} (good for ${campaign.offerValidDays} days)` : "No offer"}</p>
        </div>
      </div>
      <p className="text-slate-500">Sent campaigns cannot be changed.</p>
    </div>
  );
}

function SendDialog({ campaign, status, onClose }: { campaign: CampaignRow; status?: IntegrationStatus; onClose: () => void }) {
  const toast = useToast();
  const channel = campaign.channel === "sms" ? "sms" : "email";
  const count = useAudienceCount(campaign.audience, channel);
  const simulated = status ? !status[channel].live : null;
  const send = useMutation({
    mutationFn: () => api<SendResult>("POST", `/api/campaigns/${campaign.id}/send`),
    onSuccess: async (result) => {
      await refreshAll();
      if (result.delivered === 0) {
        toast(result.error ?? "No messages could be delivered.", "error");
      } else if (result.simulated) {
        toast(`Simulated: ${result.delivered} ${result.delivered === 1 ? "message was" : "messages were"} logged. Nothing was delivered.`);
      } else {
        toast(`Sent to ${result.delivered} ${result.delivered === 1 ? "guest" : "guests"}.${result.failed ? ` ${result.failed} could not be delivered.` : ""}`);
      }
      onClose();
    },
  });
  const reachable = count.data?.reachable;

  return (
    <div className="space-y-4">
      {count.isLoading ? (
        <Loading label="Counting guests" />
      ) : count.isError ? (
        <Notice tone="red">{errorMessage(count.error)}</Notice>
      ) : reachable === 0 ? (
        <Notice tone="amber">No one in this audience has given permission for {channel === "email" ? "email" : "texts"} yet, so there is no one to send to.</Notice>
      ) : (
        <p className="text-sm leading-6 text-slate-700">
          <span className="font-semibold text-slate-900">
            {reachable?.toLocaleString()} {reachable === 1 ? "guest" : "guests"}
          </span>{" "}
          will get this {channel === "email" ? "email" : "text"} right away. Only members who gave permission for {channel === "email" ? "email" : "texts"} are included. This
          cannot be undone.
        </p>
      )}
      {simulated === true && (
        <Notice tone="amber" title="This send will be simulated">
          {status?.demo ? "The demo restaurant never sends real messages. " : `${channel === "email" ? "Email" : "Text messaging"} is not connected yet. `}
          Simulated means each message is logged so you can see how it works, but nothing is delivered to guests.{" "}
          {!status?.demo && (
            <Link href="/integrations" className="font-semibold underline underline-offset-2">
              Connect it in Integrations
            </Link>
          )}
        </Notice>
      )}
      {simulated === false && <Notice tone="blue">This is a real send. Guests will receive it within a few minutes.</Notice>}
      {send.isError && (
        <Notice tone="red" title="This campaign is not ready to send">
          {errorMessage(send.error)}
        </Notice>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => send.mutate()} loading={send.isPending} disabled={count.isLoading || reachable === 0}>
          <Send className="h-4 w-4" aria-hidden />
          {simulated ? "Run simulated send" : "Send now"}
        </Button>
      </div>
    </div>
  );
}

function ScheduleDialog({ campaign, onClose }: { campaign: CampaignRow; onClose: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(() => {
    const planned = campaign.scheduledAt ? new Date(campaign.scheduledAt) : null;
    if (planned && planned.getTime() > Date.now() + 5 * 60_000) return toLocalInput(planned);
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setHours(10, 0, 0, 0);
    return toLocalInput(tomorrow);
  });
  const [localError, setLocalError] = useState("");
  const schedule = useMutation({
    mutationFn: (scheduledAt: string) => api("POST", `/api/campaigns/${campaign.id}/schedule`, { scheduledAt }),
    onSuccess: async () => {
      await refreshAll();
      toast("Scheduled. It will go out on its own at that time.");
      onClose();
    },
  });
  const submit = () => {
    const when = new Date(value);
    if (!value || Number.isNaN(when.getTime())) return setLocalError("Pick a date and time.");
    setLocalError("");
    schedule.mutate(when.toISOString());
  };
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Field label="Send on" required error={localError || undefined} hint="Uses the clock on this device.">
        {(p) => <Input {...p} type="datetime-local" value={value} min={toLocalInput(new Date())} onChange={(e) => setValue(e.target.value)} />}
      </Field>
      {schedule.isError && (
        <Notice tone="red" title="This campaign is not ready to schedule">
          {errorMessage(schedule.error)}
        </Notice>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={schedule.isPending}>
          <CalendarClock className="h-4 w-4" aria-hidden />
          Schedule
        </Button>
      </div>
    </form>
  );
}

function DeleteDialog({ campaign, onClose }: { campaign: CampaignRow; onClose: () => void }) {
  const toast = useToast();
  const remove = useMutation({
    mutationFn: () => api("DELETE", `/api/campaigns/${campaign.id}`),
    onSuccess: async () => {
      await refreshAll();
      toast("Campaign deleted.");
      onClose();
    },
  });
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-slate-700">
        Delete <span className="font-semibold text-slate-900">{campaign.name}</span>?{" "}
        {campaign.status === "sent" ? "Its results will no longer show in this list." : "This cannot be undone."}
        {campaign.calendarKey ? " It will also be removed from your content calendar." : ""}
      </p>
      {remove.isError && <Notice tone="red">{errorMessage(remove.error)}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Keep it
        </Button>
        <Button variant="danger" onClick={() => remove.mutate()} loading={remove.isPending}>
          <Trash2 className="h-4 w-4" aria-hidden />
          Delete
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------- Page ------------------------------- */

export default function Campaigns() {
  const toast = useToast();
  const me = useMe();
  const [, navigate] = useLocation();
  const search = useSearch();
  const campaignsQuery = useQuery<CampaignRow[]>({ queryKey: ["/api/campaigns"] });
  const integrations = useQuery<IntegrationStatus>({ queryKey: ["/api/integrations"] });
  const [tab, setTab] = useState<StatusKey>("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const visitGoal = me.data?.restaurant.visitGoal ?? 4;

  const list = useMemo(() => {
    const rows = (campaignsQuery.data ?? []).filter((c) => c.channel === "email" || c.channel === "sms");
    // Your own campaigns first (newest on top), then the calendar drafts in calendar order.
    return [...rows.filter((c) => !c.calendarKey), ...rows.filter((c) => c.calendarKey)];
  }, [campaignsQuery.data]);
  const counts = useMemo(() => {
    const map: Record<string, number> = { all: list.length };
    for (const c of list) map[c.status] = (map[c.status] ?? 0) + 1;
    return map;
  }, [list]);
  const shown = tab === "all" ? list : list.filter((c) => c.status === tab);

  // Open the editor when another page links here with ?edit=ID.
  const editId = Number(new URLSearchParams(search).get("edit")) || 0;
  const handledEdit = useRef(0);
  useEffect(() => {
    if (!editId || !campaignsQuery.data || handledEdit.current === editId) return;
    handledEdit.current = editId;
    const target = list.find((c) => c.id === editId);
    if (!target) {
      toast("That campaign could not be found.", "error");
      return;
    }
    setDialog({ type: target.status === "sent" ? "view" : "edit", campaign: target });
  }, [editId, campaignsQuery.data, list, toast]);

  const closeDialog = () => {
    setDialog(null);
    if (editId) navigate("/campaigns", { replace: true });
  };

  const unschedule = useMutation({
    mutationFn: (id: number) => api("POST", `/api/campaigns/${id}/unschedule`),
    onSuccess: async () => {
      await refreshAll();
      toast("Back to draft. It will not go out until you send or schedule it.");
    },
    onError: (err) => toast(errorMessage(err), "error"),
  });

  const status = integrations.data;
  const simulatedChannels = status ? [!status.email.live && "Email", !status.sms.live && "Text messaging"].filter(Boolean) : [];

  return (
    <>
      <PageHeader
        title="Campaigns"
        description="Send an email or a text to your members. Fill a slow night, bring back a favorite dish, or say thank you."
        action={
          <Button onClick={() => setDialog({ type: "edit", campaign: null })}>
            <Plus className="h-4 w-4" aria-hidden />
            New campaign
          </Button>
        }
      />

      {status && simulatedChannels.length > 0 && (
        <Notice
          tone="amber"
          className="mb-4"
          title={status.demo ? "Demo mode: sends are simulated" : `${simulatedChannels.join(" and ")} ${simulatedChannels.length > 1 ? "are" : "is"} not connected yet`}
        >
          Simulated means messages are logged here so you can see how everything works, but nothing is delivered to guests.{" "}
          {!status.demo && (
            <Link href="/integrations" className="font-semibold underline underline-offset-2">
              Connect in Integrations
            </Link>
          )}
        </Notice>
      )}
      {status && !status.postalAddressSet && (
        <Notice tone="amber" className="mb-4" title="Add your postal address before sending email">
          The CAN-SPAM Act requires a postal address in every marketing email.{" "}
          <Link href="/settings" className="font-semibold underline underline-offset-2">
            Add it in Settings
          </Link>
        </Notice>
      )}

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter campaigns by status">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-medium",
              tab === t.key ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {t.label} <span className={tab === t.key ? "text-blue-100" : "text-slate-500"}>{counts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      {campaignsQuery.isLoading ? (
        <Loading label="Loading campaigns" />
      ) : campaignsQuery.isError ? (
        <ErrorState error={campaignsQuery.error} onRetry={() => campaignsQuery.refetch()} />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Megaphone className="h-6 w-6" aria-hidden />}
            title="No campaigns yet"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setDialog({ type: "edit", campaign: null })}>
                  <Plus className="h-4 w-4" aria-hidden />
                  Write your first campaign
                </Button>
                <Link href="/calendar" className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                  Load ready-made drafts
                </Link>
              </div>
            }
          >
            A good first campaign: a members-only offer for your slowest night of the week.
          </EmptyState>
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState title="Nothing here">No campaigns have this status right now.</EmptyState>
        </Card>
      ) : (
        <ul className="space-y-3">
          {shown.map((c) => {
            const done = c.status === "sent";
            return (
              <li key={c.id}>
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900">{c.name}</h2>
                        <ChannelBadge channel={c.channel} />
                        <StatusBadge status={c.status} />
                        {done && c.simulated && <Badge tone="amber">Simulated</Badge>}
                        {c.calendarKey && (
                          <Badge>
                            Calendar: month {c.calendarMonth}, week {c.calendarWeek}
                          </Badge>
                        )}
                      </div>
                      {c.subject && <p className="mt-1 truncate text-sm text-slate-700">{c.subject}</p>}
                      <p className="mt-1 text-sm text-slate-600">
                        {audienceSummary(c.audience, visitGoal)} · {whenLabel(c)}
                      </p>
                      {c.offerText && <p className="mt-1 text-sm text-slate-600">Offer: {c.offerText}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {done ? (
                        <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "view", campaign: c })}>
                          <Eye className="h-4 w-4" aria-hidden />
                          View
                        </Button>
                      ) : (
                        <>
                          <Button size="sm" onClick={() => setDialog({ type: "send", campaign: c })}>
                            <Send className="h-4 w-4" aria-hidden />
                            Send now
                          </Button>
                          {c.status === "scheduled" ? (
                            <Button variant="secondary" size="sm" onClick={() => unschedule.mutate(c.id)} loading={unschedule.isPending && unschedule.variables === c.id}>
                              <Undo2 className="h-4 w-4" aria-hidden />
                              Unschedule
                            </Button>
                          ) : (
                            <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "schedule", campaign: c })}>
                              <CalendarClock className="h-4 w-4" aria-hidden />
                              Schedule
                            </Button>
                          )}
                          <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "edit", campaign: c })}>
                            <Pencil className="h-4 w-4" aria-hidden />
                            Edit
                          </Button>
                        </>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ type: "delete", campaign: c })} aria-label={`Delete ${c.name}`}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </div>

                  {c.status === "failed" && (
                    <Notice tone="red" className="mt-3" title="This campaign did not go out">
                      {c.failureReason ?? "No messages could be delivered."} Fix the problem, then send it again.
                    </Notice>
                  )}

                  {done && (
                    <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-sm">
                      <div>
                        <dt className="text-slate-600">{c.simulated ? "Logged" : "Delivered"}</dt>
                        <dd className="mt-0.5 text-lg font-bold text-slate-900">{c.delivered.toLocaleString()}</dd>
                        {c.failed > 0 && <dd className="text-xs text-red-700">{c.failed} failed</dd>}
                      </div>
                      <div>
                        <dt className="text-slate-600">Click rate</dt>
                        <dd className="mt-0.5 text-lg font-bold text-slate-900">{percent(c.clicked, c.delivered)}</dd>
                        <dd className="text-xs text-slate-500">{c.clicked} clicked</dd>
                      </div>
                      <div>
                        <dt className="text-slate-600">Offers used</dt>
                        <dd className="mt-0.5 text-lg font-bold text-slate-900">{c.offerText ? c.redeemed.toLocaleString() : "None"}</dd>
                        {!c.offerText && <dd className="text-xs text-slate-500">No offer attached</dd>}
                      </div>
                    </dl>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Notice tone="blue" className="mt-6" title="Built-in safeguards">
        Every email automatically includes your restaurant's postal address and an unsubscribe link. Every text ends with "Reply STOP to opt out". Messages only go to
        guests who gave permission for that channel. This is general information, not legal advice.
      </Notice>

      <Modal
        open={dialog?.type === "edit"}
        onClose={closeDialog}
        wide
        title={dialog?.type === "edit" && dialog.campaign ? "Edit campaign" : "New campaign"}
        description="Save it as a draft first. You choose when it goes out."
      >
        {dialog?.type === "edit" && <CampaignEditor key={dialog.campaign?.id ?? "new"} campaign={dialog.campaign} visitGoal={visitGoal} onClose={closeDialog} />}
      </Modal>
      <Modal open={dialog?.type === "view"} onClose={closeDialog} title={dialog?.type === "view" ? dialog.campaign.name : "Campaign"}>
        {dialog?.type === "view" && <ViewCampaign campaign={dialog.campaign} visitGoal={visitGoal} />}
      </Modal>
      <Modal open={dialog?.type === "send"} onClose={closeDialog} title={dialog?.type === "send" ? `Send "${dialog.campaign.name}"?` : "Send campaign"}>
        {dialog?.type === "send" && <SendDialog campaign={dialog.campaign} status={status} onClose={closeDialog} />}
      </Modal>
      <Modal
        open={dialog?.type === "schedule"}
        onClose={closeDialog}
        title={dialog?.type === "schedule" ? `Schedule "${dialog.campaign.name}"` : "Schedule campaign"}
        description="It goes out on its own at the time you pick."
      >
        {dialog?.type === "schedule" && <ScheduleDialog campaign={dialog.campaign} onClose={closeDialog} />}
      </Modal>
      <Modal open={dialog?.type === "delete"} onClose={closeDialog} title="Delete campaign">
        {dialog?.type === "delete" && <DeleteDialog campaign={dialog.campaign} onClose={closeDialog} />}
      </Modal>
    </>
  );
}
