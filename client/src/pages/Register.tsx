import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, useLocation } from "wouter";
import { Check } from "lucide-react";
import { registerSchema, type RegisterInput } from "@shared/schema";
import { api, queryClient } from "@/lib/api";
import { PublicLayout } from "@/components/PublicLayout";
import { Button, Card, Field, Input, errorMessage } from "@/components/ui";

export default function Register() {
  const [, navigate] = useLocation();
  const planSlug = new URLSearchParams(window.location.search).get("plan") ?? undefined;
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { restaurantName: "", name: "", email: "", password: "", planSlug },
  });
  const { errors } = form.formState;
  const register = useMutation({
    mutationFn: (v: RegisterInput) => api("POST", "/api/auth/register", v),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate("/app");
    },
  });
  return (
    <PublicLayout>
      <div className="bg-slate-50 px-4 py-16">
        <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-[1fr_1.1fr] md:items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Start your free 14-day trial</h1>
            <p className="mt-3 text-slate-600">Create your restaurant's club in about a minute.</p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              {["Your own sign-up page and QR code", "Ready-made welcome, birthday and visit-reward messages", "A 30-day checklist to launch your club", "No credit card required"].map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <Card className="p-6 sm:p-8">
            <form onSubmit={form.handleSubmit((v) => register.mutate(v))} noValidate className="space-y-4">
              <Field label="Restaurant name" required error={errors.restaurantName?.message}>
                {(p) => <Input autoComplete="organization" {...p} {...form.register("restaurantName")} />}
              </Field>
              <Field label="Your name" required error={errors.name?.message}>
                {(p) => <Input autoComplete="name" {...p} {...form.register("name")} />}
              </Field>
              <Field label="Email" required error={errors.email?.message}>
                {(p) => <Input type="email" autoComplete="email" {...p} {...form.register("email")} />}
              </Field>
              <Field label="Password" required error={errors.password?.message} hint="At least 10 characters.">
                {(p) => <Input type="password" autoComplete="new-password" {...p} {...form.register("password")} />}
              </Field>
              {register.isError && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                  {errorMessage(register.error)}
                </p>
              )}
              <Button type="submit" className="w-full" size="lg" loading={register.isPending}>
                Create my club
              </Button>
              <p className="text-center text-xs leading-5 text-slate-500">
                By creating an account you agree to the{" "}
                <a href="/terms" className="underline underline-offset-2">terms</a> and{" "}
                <a href="/privacy" className="underline underline-offset-2">privacy policy</a>.
              </p>
            </form>
            <p className="mt-5 text-center text-sm text-slate-600">
              Already have an account?{" "}
              <Link href="/login" className="font-medium text-blue-700 underline underline-offset-2">
                Log in
              </Link>
            </p>
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}
