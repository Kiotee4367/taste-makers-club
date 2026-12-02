import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, useLocation } from "wouter";
import { loginSchema, type LoginInput } from "@shared/schema";
import { api, queryClient } from "@/lib/api";
import { PublicLayout } from "@/components/PublicLayout";
import { DemoButton } from "@/components/DemoButton";
import { Button, Card, Field, Input, errorMessage } from "@/components/ui";

export default function Login() {
  const [, navigate] = useLocation();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const login = useMutation({
    mutationFn: (v: LoginInput) => api("POST", "/api/auth/login", v),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate("/app");
    },
  });
  return (
    <PublicLayout>
      <div className="bg-slate-50 px-4 py-16">
        <Card className="mx-auto max-w-md p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Log in</h1>
          <p className="mt-1 text-sm text-slate-600">Welcome back. Enter your details to open your dashboard.</p>
          <form onSubmit={form.handleSubmit((v) => login.mutate(v))} noValidate className="mt-6 space-y-4">
            <Field label="Email" error={form.formState.errors.email?.message}>
              {(p) => <Input type="email" autoComplete="email" {...p} {...form.register("email")} />}
            </Field>
            <Field label="Password" error={form.formState.errors.password?.message}>
              {(p) => <Input type="password" autoComplete="current-password" {...p} {...form.register("password")} />}
            </Field>
            {login.isError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                {errorMessage(login.error)}
              </p>
            )}
            <Button type="submit" className="w-full" size="lg" loading={login.isPending}>
              Log in
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-slate-600">
            New here?{" "}
            <Link href="/register" className="font-medium text-blue-700 underline underline-offset-2">
              Start your free trial
            </Link>
          </p>
          <div className="mt-5 border-t border-slate-100 pt-5 text-center">
            <DemoButton size="md" className="w-full" />
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
