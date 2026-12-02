import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useParams } from "wouter";
import { Gift, PartyPopper } from "lucide-react";
import { DINING_FREQUENCIES, EMAIL_CONSENT_TEXT, FREQUENCY_LABELS, joinSchema, smsConsentText, type JoinInput } from "@shared/schema";
import { api } from "@/lib/api";
import { MONTHS, shortDate } from "@/lib/utils";
import { GuestShell } from "@/components/PublicLayout";
import { Button, Card, Checkbox, ErrorState, Field, Input, Loading, Select, errorMessage } from "@/components/ui";

type Club = { slug: string; name: string; clubName: string; welcomeReward: string; localAreaLabel: string; visitorLabel: string; brandColor: string; isDemo: boolean };
type JoinResult = { alreadyMember: boolean; reward: { description: string; code: string; expiresAt: string | null } | null };

export default function Join() {
  const { slug } = useParams<{ slug: string }>();
  const club = useQuery<Club>({ queryKey: [`/api/public/club/${slug}`] });
  const params = new URLSearchParams(window.location.search);

  const form = useForm<JoinInput>({
    resolver: zodResolver(joinSchema),
    defaultValues: {
      firstName: "", lastName: "", email: "", phone: "", birthMonth: "", birthDay: "", favoriteDish: "", heardAbout: "",
      diningFrequency: "", residency: "", emailConsent: false, smsConsent: false, website: "",
      source: params.get("src") ?? "", staffId: params.get("staff") ?? "",
    },
  });
  const { errors } = form.formState;
  const join = useMutation({ mutationFn: (v: JoinInput) => api<JoinResult>("POST", `/api/public/club/${slug}/join`, v) });

  if (club.isLoading) return <Loading />;
  if (club.isError) return <GuestShell><ErrorState error={club.error} /></GuestShell>;
  const c = club.data!;

  if (join.isSuccess) {
    const { reward, alreadyMember } = join.data;
    return (
      <GuestShell color={c.brandColor} demo={c.isDemo}>
        <Card className="p-6 text-center sm:p-8" >
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <PartyPopper className="h-7 w-7" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-slate-900" role="status">
            {alreadyMember ? "You are already a member" : `Thank you for joining the ${c.clubName}!`}
          </h1>
          {reward ? (
            <>
              <p className="mt-3 text-slate-600">Your welcome reward: {reward.description}.</p>
              <div className="mx-auto mt-5 max-w-xs rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Show this code to your server</p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-widest text-slate-900">{reward.code}</p>
                {reward.expiresAt && <p className="mt-1 text-xs text-slate-500">Good through {shortDate(reward.expiresAt)}</p>}
              </div>
              <p className="mt-4 text-sm text-slate-500">Take a screenshot so you have it next time. We also sent it to you.</p>
            </>
          ) : (
            <p className="mt-3 text-slate-600">
              {alreadyMember ? `We updated your details. Watch for news and offers from ${c.name}.` : "Watch for your welcome reward."}
            </p>
          )}
        </Card>
      </GuestShell>
    );
  }

  return (
    <GuestShell color={c.brandColor} demo={c.isDemo}>
      <Card className="p-5 sm:p-8">
        <p className="text-sm font-semibold" style={{ color: c.brandColor }}>{c.name}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Join the {c.clubName}</h1>
        <p className="mt-3 flex gap-3 rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-700">
          <Gift className="mt-0.5 h-5 w-5 shrink-0" style={{ color: c.brandColor }} aria-hidden />
          <span>Get {c.welcomeReward}, plus first word on new dishes, themed dinners and members-only offers.</span>
        </p>

        <form onSubmit={form.handleSubmit((v) => join.mutate(v))} noValidate className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" required error={errors.firstName?.message}>
              {(p) => <Input autoComplete="given-name" {...p} {...form.register("firstName")} />}
            </Field>
            <Field label="Last name" error={errors.lastName?.message}>
              {(p) => <Input autoComplete="family-name" {...p} {...form.register("lastName")} />}
            </Field>
            <Field label="Email" error={errors.email?.message}>
              {(p) => <Input type="email" inputMode="email" autoComplete="email" {...p} {...form.register("email")} />}
            </Field>
            <Field label="Mobile number" error={errors.phone?.message}>
              {(p) => <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="(775) 555-0123" {...p} {...form.register("phone")} />}
            </Field>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-slate-800">Birthday (month and day)</legend>
            <div className="grid grid-cols-2 gap-4">
              <Select aria-label="Birthday month" aria-invalid={Boolean(errors.birthDay)} {...form.register("birthMonth")}>
                <option value="">Month</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </Select>
              <Select aria-label="Birthday day" aria-invalid={Boolean(errors.birthDay)} {...form.register("birthDay")}>
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i} value={i + 1}>{i + 1}</option>
                ))}
              </Select>
            </div>
            {errors.birthDay?.message ? (
              <p role="alert" className="mt-1.5 text-sm text-red-700">{String(errors.birthDay.message)}</p>
            ) : (
              <p className="mt-1.5 text-sm text-slate-500">So we can send you a birthday treat. No year needed.</p>
            )}
          </fieldset>

          <Field label="Favorite dish" error={errors.favoriteDish?.message}>
            {(p) => <Input {...p} {...form.register("favoriteDish")} />}
          </Field>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-800">How often do you dine with us?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {DINING_FREQUENCIES.map((f) => (
                <label key={f} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 has-[:checked]:border-blue-500 has-[:checked]:bg-blue-50">
                  <input type="radio" value={f} className="h-4 w-4 accent-blue-600" {...form.register("diningFrequency")} />
                  {FREQUENCY_LABELS[f]}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-800">Where do you call home?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([["local", c.localAreaLabel], ["visitor", c.visitorLabel]] as const).map(([value, label]) => (
                <label key={value} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 has-[:checked]:border-blue-500 has-[:checked]:bg-blue-50">
                  <input type="radio" value={value} className="h-4 w-4 accent-blue-600" {...form.register("residency")} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <Field label="How did you hear about us?" error={errors.heardAbout?.message}>
            {(p) => <Input {...p} {...form.register("heardAbout")} />}
          </Field>

          {/* Hidden from people. Bots fill it in and get ignored. */}
          <div className="hidden" aria-hidden>
            <label>
              Website
              <input tabIndex={-1} autoComplete="off" {...form.register("website")} />
            </label>
          </div>

          <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <legend className="px-1 text-sm font-medium text-slate-800">Contact preferences</legend>
            <Checkbox label={EMAIL_CONSENT_TEXT} {...form.register("emailConsent")} />
            <Checkbox label={smsConsentText(c.name)} {...form.register("smsConsent")} />
            {errors.emailConsent?.message && (
              <p role="alert" className="text-sm text-red-700">{errors.emailConsent.message}</p>
            )}
          </fieldset>

          {join.isError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{errorMessage(join.error)}</p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={join.isPending} style={{ backgroundColor: c.brandColor }}>
            Join the {c.clubName}
          </Button>
          <p className="text-center text-xs leading-5 text-slate-500">
            We use your details only to send you news and offers from {c.name}. See our{" "}
            <a href="/privacy" className="underline underline-offset-2">privacy policy</a>.
          </p>
        </form>
      </Card>
    </GuestShell>
  );
}
