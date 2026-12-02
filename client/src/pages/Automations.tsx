import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Cake, Gift, PartyPopper, Repeat, Zap } from "lucide-react";
import { AUTOMATION_TYPES, automationSchema, type Automation, type AutomationInput, type AutomationType, type Restaurant } from "@shared/schema";
import { AUTOMATION_INFO, BENCHMARKS, MERGE_TAGS } from "@shared/content";
import { api, refreshAll, useMe } from "@/lib/api";
import { cn, percent } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Loading,
  Notice,
  PageHeader,
  Textarea,
  errorMessage,
  useToast,
} from "@/components/ui";

type AutomationRow = Automation & { delivered: number; clicked: number };
type IntegrationStatus = { demo: boolean; email: { live: boolean }; sms: { live: boolean }; postalAddressSet: boolean };

const ICONS: Record<string, typeof Gift> = { welcome: PartyPopper, return_visit: Repeat, visit_goal: Gift, birthday: Cake };

/** The reward each message delivers. The wording lives in Settings. */
function rewardFor(type: string, r: Restaurant): { reward: string; detail: string } {
  switch (type) {
    case "welcome":
      return { reward: r.welcomeReward, detail: "Guests also see their reward code on the thank-you screen right after they join." };
    case "return_visit":
      return { reward: r.returnReward, detail: "Goes out when a member's second visit is logged, to earn visit three." };
    case "visit_goal":
      return { reward: r.visitGoalReward, detail: `Goes out the moment a member's visit number ${r.visitGoal} is logged.` };
    case "birthday":
      return {
        reward: r.birthdayReward,
        detail: `Goes out ${r.birthdayLeadDays} ${r.birthdayLeadDays === 1 ? "day" : "days"} before the birthday. The reward is good through the end of the birthday month.`,
      };
    default:
      return { reward: "", detail: "" };
  }
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors", checked ? "bg-blue-600" : "bg-slate-300")}
    >
      <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-6" : "translate-x-1")} />
    </button>
  );
}

function AutomationCard({ automation, restaurant, status }: { automation: AutomationRow; restaurant: Restaurant; status?: IntegrationStatus }) {
  const toast = useToast();
  const type = automation.type as AutomationType;
  const info = AUTOMATION_INFO[type] ?? { title: automation.type, when: "", why: "" };
  const Icon = ICONS[automation.type] ?? Zap;
  const { reward, detail } = rewardFor(automation.type, restaurant);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm<AutomationInput>({
    resolver: zodResolver(automationSchema),
    defaultValues: {
      enabled: automation.enabled,
      sendEmail: automation.sendEmail,
      sendSms: automation.sendSms,
      emailSubject: automation.emailSubject,
      emailBody: automation.emailBody,
      smsBody: automation.smsBody,
    },
  });
  const enabled = watch("enabled");
  const sendEmail = watch("sendEmail");
  const sendSms = watch("sendSms");
  const smsBody = watch("smsBody") ?? "";

  const save = useMutation({
    mutationFn: (values: AutomationInput) => api("PATCH", `/api/automations/${automation.type}`, values),
    onSuccess: async (_data, values) => {
      reset(values);
      await refreshAll();
      toast(`${info.title} saved.`);
    },
  });

  const runBirthdays = useMutation({
    mutationFn: () => api<{ sent: number }>("POST", "/api/automations/birthday/run"),
    onSuccess: async (result) => {
      await refreshAll();
      toast(
        result.sent > 0
          ? `${result.sent} birthday ${result.sent === 1 ? "offer" : "offers"} went out.`
          : "No new birthdays are coming up. Everyone due an offer already has one.",
      );
    },
    onError: (err) => toast(errorMessage(err), "error"),
  });

  return (
    <Card>
      <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">{info.title}</h2>
              <p className="mt-0.5 text-sm text-slate-600">{info.when}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">{enabled ? "On" : "Off"}</span>
            <Switch checked={enabled} onChange={(next) => setValue("enabled", next, { shouldDirty: true })} label={`${info.title}: turn on or off`} />
          </div>
        </div>

        <CardBody className="space-y-5">
          <p className="text-sm leading-6 text-slate-700">{info.why}</p>

          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reward this message delivers</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{reward || "Not set"}</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {detail}{" "}
              <Link href="/settings" className="font-semibold text-blue-700 underline underline-offset-2">
                Change it in Settings
              </Link>
            </p>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-900">Send it by</legend>
            <div className="mt-2 flex flex-wrap gap-x-8 gap-y-2">
              <Checkbox label="Email" {...register("sendEmail")} />
              <Checkbox label="Text message" {...register("sendSms")} />
            </div>
            <p className="mt-2 text-sm text-slate-500">Each guest only gets the kinds of messages they gave permission for.</p>
          </fieldset>

          {enabled && !sendEmail && !sendSms && (
            <Notice tone="amber">This message is on, but neither email nor text is ticked, so nothing will go out. The reward is still created for the guest.</Notice>
          )}
          {sendEmail && !restaurant.postalAddress && (
            <Notice tone="amber" title="Emails cannot go out yet">
              Add your postal address first. The CAN-SPAM Act requires it in every marketing email.{" "}
              <Link href="/settings" className="font-semibold underline underline-offset-2">
                Add it in Settings
              </Link>
            </Notice>
          )}

          {(sendEmail || errors.emailSubject || errors.emailBody) && (
            <div className="space-y-4">
              <Field label="Email subject" required error={errors.emailSubject?.message}>
                {(p) => <Input {...p} {...register("emailSubject")} />}
              </Field>
              <Field label="Email message" required error={errors.emailBody?.message} hint="Your postal address and an unsubscribe link are added at the bottom for you.">
                {(p) => <Textarea {...p} {...register("emailBody")} className="min-h-[200px]" />}
              </Field>
            </div>
          )}
          {(sendSms || errors.smsBody) && (
            <Field
              label="Text message"
              required
              error={errors.smsBody?.message}
              hint={`${smsBody.length} of 480 characters. "Reply STOP to opt out" is added for you.`}
            >
              {(p) => <Textarea {...p} {...register("smsBody")} className="min-h-[96px]" />}
            </Field>
          )}

          <dl className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm sm:max-w-sm">
            <div>
              <dt className="text-slate-600">{status && !status.email.live && !status.sms.live ? "Logged so far" : "Sent so far"}</dt>
              <dd className="mt-0.5 text-lg font-bold text-slate-900">{automation.delivered.toLocaleString()}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Click rate</dt>
              <dd className="mt-0.5 text-lg font-bold text-slate-900">{automation.delivered ? percent(automation.clicked, automation.delivered) : "No data yet"}</dd>
            </div>
          </dl>

          {save.isError && (
            <Notice tone="red" title="Could not save">
              {errorMessage(save.error)}
            </Notice>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={save.isPending} disabled={!isDirty}>
              Save changes
            </Button>
            {isDirty && <Badge tone="amber">Unsaved changes</Badge>}
            {automation.type === "birthday" && (
              <Button variant="secondary" onClick={() => runBirthdays.mutate()} loading={runBirthdays.isPending} className="sm:ml-auto">
                <Cake className="h-4 w-4" aria-hidden />
                Check birthdays now
              </Button>
            )}
          </div>
          {automation.type === "birthday" && (
            <p className="text-sm text-slate-500">Birthdays are also checked automatically in the background, so you never need to press this. Each guest gets one birthday offer a year.</p>
          )}
        </CardBody>
      </form>
    </Card>
  );
}

export default function Automations() {
  const me = useMe();
  const automations = useQuery<AutomationRow[]>({ queryKey: ["/api/automations"] });
  const integrations = useQuery<IntegrationStatus>({ queryKey: ["/api/integrations"] });
  const restaurant = me.data?.restaurant;
  const status = integrations.data;

  const order: readonly string[] = AUTOMATION_TYPES;
  const rows = [...(automations.data ?? [])].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const simulatedChannels = status ? [!status.email.live && "Email", !status.sms.live && "Text messaging"].filter(Boolean) : [];

  return (
    <>
      <PageHeader
        title="Automated messages"
        description="Set these up once and they run on their own in the background. They greet new members, reward return visits and remember birthdays."
      />

      {status && simulatedChannels.length > 0 && (
        <Notice
          tone="amber"
          className="mb-4"
          title={status.demo ? "Demo mode: messages are simulated" : `${simulatedChannels.join(" and ")} ${simulatedChannels.length > 1 ? "are" : "is"} not connected yet`}
        >
          Simulated means each message is logged so you can see how it works, but nothing is delivered to guests. Rewards are still created, and guests still see their
          welcome code on screen when they join.{" "}
          {!status.demo && (
            <Link href="/integrations" className="font-semibold underline underline-offset-2">
              Connect in Integrations
            </Link>
          )}
        </Notice>
      )}

      {automations.isLoading || me.isLoading ? (
        <Loading label="Loading your automated messages" />
      ) : automations.isError ? (
        <ErrorState error={automations.error} onRetry={() => automations.refetch()} />
      ) : !restaurant || rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Zap className="h-6 w-6" aria-hidden />} title="No automated messages found">
            Refresh the page to set them up again.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-6">
          <Notice tone="blue" title="Why automate?">
            Automated messages beat one-off blasts. Klaviyo's 2026 benchmarks put a good click rate at {BENCHMARKS.emailFlowClickRate}% for automated emails, compared with{" "}
            {BENCHMARKS.emailCampaignClickRate}% for regular email campaigns, across all industries. Those are industry figures, not a promise for your restaurant.{" "}
            <a href={BENCHMARKS.url} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
              Source: {BENCHMARKS.source}
            </a>
          </Notice>

          {rows.map((a) => (
            <AutomationCard key={a.id} automation={a} restaurant={restaurant} status={status} />
          ))}

          <Card>
            <CardHeader title="Personal touches you can type into any message" description="Type these exactly as shown, with the curly brackets. Each guest sees their own details." />
            <CardBody>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {MERGE_TAGS.map((t) => (
                  <div key={t.tag} className="flex flex-wrap items-baseline gap-x-2">
                    <dt>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">{t.tag}</code>
                    </dt>
                    <dd className="text-slate-600">{t.meaning}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm leading-6 text-slate-600">
                In these automated messages, the offer is the reward shown on each card above, and the offer link opens the guest's personal code to show their server.
              </p>
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
