import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Gift } from "lucide-react";
import { shortDate } from "@/lib/utils";
import { GuestShell } from "@/components/PublicLayout";
import { Card, ErrorState, Loading } from "@/components/ui";

type OfferData = {
  club: { name: string; clubName: string; brandColor: string; isDemo: boolean };
  firstName: string;
  reward: { description: string; code: string; expiresAt: string | null; redeemedAt: string | null } | null;
};

export default function Offer() {
  const { token } = useParams<{ token: string }>();
  const offer = useQuery<OfferData>({ queryKey: [`/api/public/offer/${token}`] });
  if (offer.isLoading) return <Loading />;
  if (offer.isError) return <GuestShell><ErrorState error={offer.error} /></GuestShell>;
  const { club, firstName, reward } = offer.data!;
  const expired = reward?.expiresAt ? new Date(reward.expiresAt) < new Date() : false;
  return (
    <GuestShell color={club.brandColor} demo={club.isDemo}>
      <Card className="p-6 text-center sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50" style={{ color: club.brandColor }}>
          <Gift className="h-7 w-7" aria-hidden />
        </span>
        <p className="mt-4 text-sm font-semibold" style={{ color: club.brandColor }}>{club.name}</p>
        {!reward ? (
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Hi {firstName}, there is no offer attached to this message.</h1>
        ) : (
          <>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{firstName}, enjoy {reward.description}</h1>
            <div className="mx-auto mt-6 max-w-xs rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Show this code to your server</p>
              <p className={`mt-1 font-mono text-3xl font-bold tracking-widest ${reward.redeemedAt || expired ? "text-slate-400 line-through" : "text-slate-900"}`}>{reward.code}</p>
            </div>
            <p className="mt-4 text-sm text-slate-600" role="status">
              {reward.redeemedAt
                ? `This offer was used on ${shortDate(reward.redeemedAt)}.`
                : expired
                  ? `This offer ended on ${shortDate(reward.expiresAt)}.`
                  : reward.expiresAt
                    ? `Good through ${shortDate(reward.expiresAt)}. One use per member.`
                    : "One use per member."}
            </p>
          </>
        )}
      </Card>
    </GuestShell>
  );
}
