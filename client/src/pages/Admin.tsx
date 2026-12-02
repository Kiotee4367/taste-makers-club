import { useQuery } from "@tanstack/react-query";
import type { Lead } from "@shared/schema";
import { ApiError, useMe } from "@/lib/api";
import { shortDate } from "@/lib/utils";
import { Badge, Card, CardHeader, EmptyState, ErrorState, Loading, PageHeader, Stat } from "@/components/ui";

type Overview = {
  restaurants: { id: number; name: string; slug: string; isDemo: boolean; createdAt: string; trialEndsAt: string | null; plan: string | null; members: number; messages: number; owner: string | null }[];
  leads: Lead[];
};

export default function Admin() {
  const me = useMe();
  const isAdmin = Boolean(me.data?.user.isAdmin);
  const overview = useQuery<Overview>({ queryKey: ["/api/admin/overview"], enabled: isAdmin });

  if (!isAdmin || (overview.error instanceof ApiError && overview.error.status === 403)) {
    return (
      <>
        <PageHeader title="Admin" />
        <Card>
          <EmptyState title="This page is for the platform admin">
            You are signed in as a restaurant, so there is nothing to show here. The admin account is set up by whoever hosts the app.
          </EmptyState>
        </Card>
      </>
    );
  }
  if (overview.isLoading) return <Loading />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />;
  const { restaurants, leads } = overview.data!;
  const real = restaurants.filter((r) => !r.isDemo);

  return (
    <>
      <PageHeader title="Admin" description="Every restaurant on the platform, and everyone who asked for the field guide." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Restaurants" value={real.length} sub="not counting the demo" />
        <Stat label="Members across all clubs" value={real.reduce((s, r) => s + r.members, 0).toLocaleString()} />
        <Stat label="Field guide requests" value={leads.length} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Restaurants" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {["Restaurant", "Owner", "Plan", "Members", "Messages", "Joined", "Trial ends"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {restaurants.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <a href={`/join/${r.slug}`} target="_blank" rel="noreferrer" className="hover:underline">{r.name}</a>{" "}
                    {r.isDemo && <Badge tone="amber">Demo</Badge>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.owner}</td>
                  <td className="px-4 py-3 text-slate-600">{r.plan ?? "None"}</td>
                  <td className="px-4 py-3 text-slate-600">{r.members}</td>
                  <td className="px-4 py-3 text-slate-600">{r.messages}</td>
                  <td className="px-4 py-3 text-slate-600">{shortDate(r.createdAt)}</td>
                  <td className="px-4 py-3 text-slate-600">{shortDate(r.trialEndsAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-6">
        <CardHeader title="Field guide requests" description="People who entered their email on the home page" />
        {leads.length === 0 ? (
          <EmptyState title="No requests yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {["Email", "Restaurant", "Date"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 text-slate-900">{l.email}</td>
                    <td className="px-4 py-3 text-slate-600">{l.restaurantName}</td>
                    <td className="px-4 py-3 text-slate-600">{shortDate(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
