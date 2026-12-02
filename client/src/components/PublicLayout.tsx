import type { ReactNode } from "react";
import { Link } from "wouter";
import { UtensilsCrossed } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { useMe } from "@/lib/api";

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 text-white">
        <UtensilsCrossed className="h-5 w-5" aria-hidden />
      </span>
      <span className="hidden leading-tight min-[360px]:block">
        <span className={`block whitespace-nowrap text-sm font-bold sm:text-base ${light ? "text-white" : "text-slate-900"}`}>Taste Makers Club</span>
        <span className={`hidden whitespace-nowrap text-xs min-[420px]:block ${light ? "text-slate-400" : "text-slate-500"}`}>Repeat business made simple</span>
      </span>
    </span>
  );
}

export function PublicHeader() {
  const me = useMe();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Taste Makers Club home">
          <Logo />
        </Link>
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-3">
          <Link href="/guide" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 md:inline-block">
            Field guide
          </Link>
          <Link href="/pricing" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:inline-block">
            Pricing
          </Link>
          {me.data ? (
            <LinkButton href="/app" size="sm">
              Open dashboard
            </LinkButton>
          ) : (
            <>
              <Link href="/login" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:inline-block">
                Log in
              </Link>
              <LinkButton href="/register" size="sm">
                Start Free Trial
              </LinkButton>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

const footerLinks: { heading: string; links: { href: string; label: string }[] }[] = [
  {
    heading: "Features",
    links: [
      { href: "/#features", label: "Email and text campaigns" },
      { href: "/#features", label: "QR code sign-ups" },
      { href: "/#features", label: "Visit rewards" },
      { href: "/#how-it-works", label: "How it works" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { href: "/guide", label: "Free field guide" },
      { href: "/#faq", label: "Questions and answers" },
      { href: "/join/sample-kitchen", label: "See a sample sign-up page" },
    ],
  },
  {
    heading: "Company",
    links: [
      { href: "/pricing", label: "Pricing" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Service" },
      { href: "/login", label: "Log in" },
    ],
  },
];

export function PublicFooter() {
  return (
    <footer className="bg-slate-900 text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-xs text-sm leading-6 text-slate-400">
            The simple way for restaurants to build a guest list, bring people back, and reward their regulars.
          </p>
        </div>
        {footerLinks.map((col) => (
          <div key={col.heading}>
            <h2 className="text-sm font-semibold text-white">{col.heading}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="text-sm text-slate-400 hover:text-white">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-sm text-slate-500 sm:px-6">
          <p>© {new Date().getFullYear()} Taste Makers Club, by Strategic eMarketing.</p>
          <a href="https://strategicemarketing.com/" target="_blank" rel="noreferrer" className="hover:text-white">
            strategicemarketing.com
          </a>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold">
        Skip to content
      </a>
      <PublicHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

/** A plain centered page for guests: sign-up form, offer code, survey, unsubscribe. */
export function GuestShell({ children, color = "#2563eb", demo }: { children: ReactNode; color?: string; demo?: boolean }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="h-2" style={{ backgroundColor: color }} />
      {demo && <p className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900">Sample page for a demo restaurant. Nothing here is sent to anyone.</p>}
      <main id="main" className="mx-auto max-w-xl px-4 py-8 sm:py-12">
        {children}
      </main>
      <p className="pb-8 text-center text-xs text-slate-500">
        Powered by{" "}
        <a href="/" className="font-medium underline underline-offset-2">
          Taste Makers Club
        </a>
      </p>
    </div>
  );
}
