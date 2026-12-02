import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  ExternalLink,
  Gift,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareHeart,
  Plug,
  QrCode,
  Repeat,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { api, queryClient, useMe } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ErrorState, Loading } from "@/components/ui";
import { Logo } from "@/components/PublicLayout";

const NAV: { heading: string; items: { href: string; label: string; icon: typeof Users }[] }[] = [
  { heading: "Overview", items: [{ href: "/app", label: "Dashboard", icon: LayoutDashboard }] },
  {
    heading: "Guests",
    items: [
      { href: "/members", label: "Members", icon: Users },
      { href: "/check-in", label: "Check in a guest", icon: ClipboardCheck },
      { href: "/rewards", label: "Rewards", icon: Gift },
    ],
  },
  {
    heading: "Messages",
    items: [
      { href: "/campaigns", label: "Campaigns", icon: Megaphone },
      { href: "/calendar", label: "Content calendar", icon: CalendarDays },
      { href: "/automations", label: "Automated messages", icon: Zap },
    ],
  },
  {
    heading: "Grow",
    items: [
      { href: "/qr-code", label: "QR code and table cards", icon: QrCode },
      { href: "/playbook", label: "Three-visit playbook", icon: Repeat },
      { href: "/team", label: "Team sign-ups", icon: Trophy },
      { href: "/feedback", label: "Feedback and reviews", icon: MessageSquareHeart },
    ],
  },
  {
    heading: "Setup",
    items: [
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/integrations", label: "Integrations", icon: Plug },
    ],
  },
];

/** The signed-in workspace: sidebar, top bar and a light gray work area. Sends guests to the login page. */
export function AppLayout({ children }: { children: ReactNode }) {
  const [location, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const me = useMe();

  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (me.isSuccess && me.data === null) navigate("/login", { replace: true });
  }, [me.isSuccess, me.data, navigate]);

  if (me.isLoading) return <Loading />;
  if (me.isError) return <ErrorState error={me.error} onRetry={() => me.refetch()} />;
  if (!me.data) return null;
  const { user, restaurant } = me.data;

  const logout = async () => {
    await api("POST", "/api/auth/logout");
    queryClient.clear();
    navigate("/");
  };

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col overflow-y-auto px-3 py-4">
      <Link href="/app" className="mb-4 flex items-center gap-2 rounded-lg px-2 py-1">
        <Logo />
      </Link>
      <div className="flex-1 space-y-5">
        {NAV.map((group) => (
          <div key={group.heading}>
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.heading}</p>
            <ul className="mt-1 space-y-0.5">
              {group.items.map((item) => {
                const active = location === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium",
                        active ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-100",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {user.isAdmin && (
          <div>
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Platform</p>
            <Link
              href="/admin"
              aria-current={location === "/admin" ? "page" : undefined}
              className={cn("mt-1 flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium", location === "/admin" ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-100")}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden />
              Admin
            </Link>
          </div>
        )}
      </div>
      <div className="mt-4 space-y-0.5 border-t border-slate-200 pt-3">
        <Link href="/guide" className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
          <BookOpen className="h-4 w-4" aria-hidden />
          Field guide
        </Link>
        <button type="button" onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100">
          <LogOut className="h-4 w-4" aria-hidden />
          Log out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold">
        Skip to content
      </a>
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">{sidebar}</aside>

      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-2 top-3 rounded-md p-2 text-slate-600 hover:bg-slate-100" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {restaurant.isDemo && (
          <div className="no-print bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900">
            Demo mode. This is sample data, shared with every visitor. Messages are simulated and never sent.
          </div>
        )}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <button type="button" onClick={() => setOpen(true)} className="rounded-md p-2 text-slate-700 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{restaurant.name}</p>
          <a
            href={`/join/${restaurant.slug}`}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 sm:inline-flex"
          >
            View sign-up page
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
          <span className="hidden text-sm text-slate-600 md:inline">{user.name}</span>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
