import { Compass } from "lucide-react";
import { PublicLayout } from "@/components/PublicLayout";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Compass className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900">We could not find that page</h1>
        <p className="mt-3 text-slate-600">The link may be old or mistyped. Here are some places to go instead.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <LinkButton href="/">Home</LinkButton>
          <LinkButton href="/app" variant="secondary">Dashboard</LinkButton>
          <LinkButton href="/pricing" variant="secondary">Pricing</LinkButton>
          <LinkButton href="/guide" variant="secondary">Field guide</LinkButton>
        </div>
      </div>
    </PublicLayout>
  );
}
