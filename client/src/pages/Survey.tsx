import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useParams } from "wouter";
import { Star } from "lucide-react";
import { surveySchema, type SurveyInput } from "@shared/schema";
import { api } from "@/lib/api";
import { GuestShell } from "@/components/PublicLayout";
import { Button, Card, ErrorState, Field, Loading, Textarea, errorMessage } from "@/components/ui";

type SurveyData = { club: { name: string; brandColor: string; isDemo: boolean }; firstName: string };

export default function Survey() {
  const { token } = useParams<{ token: string }>();
  const survey = useQuery<SurveyData>({ queryKey: [`/api/public/survey/${token}`] });
  const form = useForm<SurveyInput>({ resolver: zodResolver(surveySchema), defaultValues: { rating: 0, comment: "" } });
  const rating = Number(form.watch("rating")) || 0;
  const send = useMutation({ mutationFn: (v: SurveyInput) => api<{ reviewUrl: string | null }>("POST", `/api/public/survey/${token}`, v) });

  if (survey.isLoading) return <Loading />;
  if (survey.isError) return <GuestShell><ErrorState error={survey.error} /></GuestShell>;
  const { club, firstName } = survey.data!;

  if (send.isSuccess) {
    return (
      <GuestShell color={club.brandColor} demo={club.isDemo}>
        <Card className="p-6 text-center sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900" role="status">Thank you, {firstName}.</h1>
          <p className="mt-2 text-slate-600">Your feedback goes straight to the team at {club.name}.</p>
          {send.data.reviewUrl && (
            <div className="mt-6 rounded-xl bg-slate-50 p-5">
              <p className="text-sm leading-6 text-slate-700">Would you also share your honest experience on Google? It helps other diners decide where to eat.</p>
              <a href={send.data.reviewUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-white" style={{ backgroundColor: club.brandColor }}>
                Leave a Google review
              </a>
            </div>
          )}
        </Card>
      </GuestShell>
    );
  }

  return (
    <GuestShell color={club.brandColor} demo={club.isDemo}>
      <Card className="p-6 sm:p-8">
        <p className="text-sm font-semibold" style={{ color: club.brandColor }}>{club.name}</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Two quick questions, {firstName}</h1>
        <form onSubmit={form.handleSubmit((v) => send.mutate(v))} noValidate className="mt-6 space-y-6">
          <fieldset>
            <legend className="text-sm font-medium text-slate-800">1. How was your last visit?</legend>
            <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Rating from 1 to 5 stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  onClick={() => form.setValue("rating", n, { shouldValidate: true })}
                  className="rounded-lg p-1.5 hover:bg-slate-100"
                >
                  <Star className={`h-9 w-9 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} aria-hidden />
                </button>
              ))}
            </div>
            {form.formState.errors.rating && (
              <p role="alert" className="mt-1.5 text-sm text-red-700">Pick a rating from 1 to 5 stars.</p>
            )}
          </fieldset>
          <Field label="2. What is one thing we could do better?" error={form.formState.errors.comment?.message}>
            {(p) => <Textarea rows={4} {...p} {...form.register("comment")} />}
          </Field>
          {send.isError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{errorMessage(send.error)}</p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={send.isPending} style={{ backgroundColor: club.brandColor }}>
            Send feedback
          </Button>
        </form>
      </Card>
    </GuestShell>
  );
}
