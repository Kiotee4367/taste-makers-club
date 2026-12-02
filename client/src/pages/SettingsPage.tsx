import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import type { ReactNode } from "react";
import { restaurantSettingsSchema, type PricingPlan, type Restaurant, type RestaurantSettingsInput } from "@shared/schema";
import { api, refreshAll, useMe } from "@/lib/api";
import { shortDate } from "@/lib/utils";
import { Button, Card, CardBody, CardHeader, Field, Input, Loading, Notice, PageHeader, Textarea, errorMessage, useToast } from "@/components/ui";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="grid gap-4 sm:grid-cols-2">{children}</CardBody>
    </Card>
  );
}

const dollars = (cents: number | null) => (cents === null ? "" : String(cents / 100));

function SettingsForm({ restaurant }: { restaurant: Restaurant }) {
  const toast = useToast();
  const form = useForm<RestaurantSettingsInput>({
    resolver: zodResolver(restaurantSettingsSchema),
    defaultValues: {
      name: restaurant.name,
      clubName: restaurant.clubName,
      localAreaLabel: restaurant.localAreaLabel,
      visitorLabel: restaurant.visitorLabel,
      brandColor: restaurant.brandColor,
      welcomeReward: restaurant.welcomeReward,
      returnReward: restaurant.returnReward,
      welcomeRewardCost: dollars(restaurant.welcomeRewardCostCents),
      returnRewardCost: dollars(restaurant.returnRewardCostCents),
      visitGoal: restaurant.visitGoal,
      visitGoalReward: restaurant.visitGoalReward,
      birthdayReward: restaurant.birthdayReward,
      birthdayLeadDays: restaurant.birthdayLeadDays,
      weeklySignupGoal: restaurant.weeklySignupGoal,
      senderName: restaurant.senderName ?? "",
      replyToEmail: restaurant.replyToEmail ?? "",
      postalAddress: restaurant.postalAddress ?? "",
      googleReviewUrl: restaurant.googleReviewUrl ?? "",
    },
  });
  const { errors, isDirty } = form.formState;
  const err = (key: keyof RestaurantSettingsInput) => errors[key]?.message as string | undefined;
  const save = useMutation({
    mutationFn: (v: RestaurantSettingsInput) => api("PATCH", "/api/restaurant", v),
    onSuccess: async (_data, values) => {
      toast("Settings saved");
      form.reset(values);
      await refreshAll();
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="space-y-6">
      <Section title="Restaurant and club" description="Shown on your sign-up page, table cards and messages.">
        <Field label="Restaurant name" required error={err("name")}>
          {(p) => <Input {...p} {...form.register("name")} />}
        </Field>
        <Field label="Club name" required error={err("clubName")}>
          {(p) => <Input {...p} {...form.register("clubName")} />}
        </Field>
        <Field label="Brand color" error={err("brandColor")} hint="Used on your sign-up page and table cards.">
          {(p) => <input type="color" className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" {...p} {...form.register("brandColor")} />}
        </Field>
        <Field label="Weekly sign-up goal for the team" required error={err("weeklySignupGoal")}>
          {(p) => <Input type="number" min={1} {...p} {...form.register("weeklySignupGoal")} />}
        </Field>
      </Section>

      <Section title="Sign-up form wording" description={`The two answers to "Where do you call home?"`}>
        <Field label="Answer for locals" required error={err("localAreaLabel")} hint="For example: Reno, Sparks or nearby">
          {(p) => <Input {...p} {...form.register("localAreaLabel")} />}
        </Field>
        <Field label="Answer for visitors" required error={err("visitorLabel")} hint="For example: Visiting Northern Nevada">
          {(p) => <Input {...p} {...form.register("visitorLabel")} />}
        </Field>
      </Section>

      <Section title="Rewards" description="Keep rewards easy to earn. Lead with a free item, not a discount. Each one finishes the sentence shown under the box.">
        <Field label="Welcome reward (earns visit two)" required error={err("welcomeReward")} hint={`"Get ${form.watch("welcomeReward")}"`}>
          {(p) => <Input {...p} {...form.register("welcomeReward")} />}
        </Field>
        <Field label="What that item costs you ($)" error={err("welcomeRewardCost")} hint="Optional. Used on the Playbook page.">
          {(p) => <Input type="number" min={0} step="0.01" inputMode="decimal" {...p} {...form.register("welcomeRewardCost")} />}
        </Field>
        <Field label="Visit-two offer (earns visit three)" required error={err("returnReward")} hint={`"Next time, enjoy ${form.watch("returnReward")}"`}>
          {(p) => <Input {...p} {...form.register("returnReward")} />}
        </Field>
        <Field label="What that item costs you ($)" error={err("returnRewardCost")} hint="Optional. Used on the Playbook page.">
          {(p) => <Input type="number" min={0} step="0.01" inputMode="decimal" {...p} {...form.register("returnRewardCost")} />}
        </Field>
        <Field label="Visit goal" required error={err("visitGoal")} hint="The booklet recommends the fourth visit.">
          {(p) => <Input type="number" min={2} max={20} {...p} {...form.register("visitGoal")} />}
        </Field>
        <Field label="Reward for reaching the visit goal" required error={err("visitGoalReward")} hint={`"You earned ${form.watch("visitGoalReward")}"`}>
          {(p) => <Input {...p} {...form.register("visitGoalReward")} />}
        </Field>
        <Field label="Birthday reward" required error={err("birthdayReward")} hint={`"Enjoy ${form.watch("birthdayReward")}"`}>
          {(p) => <Input {...p} {...form.register("birthdayReward")} />}
        </Field>
        <Field label="Send the birthday offer this many days early" required error={err("birthdayLeadDays")} hint="A week or two works well. The offer is good for the whole birthday month.">
          {(p) => <Input type="number" min={0} max={30} {...p} {...form.register("birthdayLeadDays")} />}
        </Field>
      </Section>

      <Section title="Sender details and compliance" description="General information, not legal advice. Have your attorney review your sign-up form and message program.">
        <Field label="Emails come from (name)" error={err("senderName")}>
          {(p) => <Input {...p} {...form.register("senderName")} />}
        </Field>
        <Field label="Replies go to (email)" error={err("replyToEmail")}>
          {(p) => <Input type="email" {...p} {...form.register("replyToEmail")} />}
        </Field>
        <Field label="Postal address" error={err("postalAddress")} hint="Required by the CAN-SPAM Act. It is added to the bottom of every email. Emails cannot be sent without it." className="sm:col-span-2">
          {(p) => <Textarea rows={2} className="min-h-0" {...p} {...form.register("postalAddress")} />}
        </Field>
        <Field label="Google review link" error={err("googleReviewUrl")} hint="Used when you invite every member to leave an honest review." className="sm:col-span-2">
          {(p) => <Input type="url" placeholder="https://g.page/r/..." {...p} {...form.register("googleReviewUrl")} />}
        </Field>
      </Section>

      <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {isDirty && <p className="text-sm text-slate-600">You have unsaved changes.</p>}
        <Button type="submit" loading={save.isPending}>
          Save settings
        </Button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const me = useMe();
  const plans = useQuery<PricingPlan[]>({ queryKey: ["/api/plans"] });
  const members = useQuery<{ total: number }>({ queryKey: ["/api/members"] });
  const restaurant = me.data?.restaurant;
  if (!restaurant) return <Loading />;
  const plan = plans.data?.find((p) => p.id === restaurant.planId);

  return (
    <>
      <PageHeader title="Settings" description="Your club's name, rewards and sender details." />
      <Card className="mb-6">
        <CardBody className="flex flex-wrap items-center justify-between gap-4 text-sm">
          <div>
            <p className="font-semibold text-slate-900">{plan ? `${plan.name} plan, $${plan.priceMonthly} a month` : "No plan selected"}</p>
            <p className="mt-0.5 text-slate-600">
              {members.data && plan ? `${members.data.total.toLocaleString()} of ${plan.maxContacts.toLocaleString()} contacts used. ` : ""}
              {restaurant.trialEndsAt ? `Free trial runs through ${shortDate(restaurant.trialEndsAt)}.` : ""}
            </p>
          </div>
          <a href={`/join/${restaurant.slug}`} target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline underline-offset-2">
            View your sign-up page
          </a>
        </CardBody>
      </Card>
      <Notice className="mb-6">Online billing is not part of this version of the app. Nothing is charged when a trial ends.</Notice>
      <SettingsForm key={restaurant.id} restaurant={restaurant} />
    </>
  );
}
