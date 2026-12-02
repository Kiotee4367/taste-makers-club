import { useMutation, useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import { api } from "@/lib/api";
import { GuestShell } from "@/components/PublicLayout";
import { Button, Card, ErrorState, Loading, errorMessage } from "@/components/ui";

type Data = { club: { name: string; clubName: string; brandColor: string; isDemo: boolean }; subscribed: boolean };

export default function Unsubscribe() {
  const { token } = useParams<{ token: string }>();
  const info = useQuery<Data>({ queryKey: [`/api/public/unsubscribe/${token}`] });
  const stop = useMutation({ mutationFn: () => api("POST", `/api/public/unsubscribe/${token}`) });
  if (info.isLoading) return <Loading />;
  if (info.isError) return <GuestShell><ErrorState error={info.error} /></GuestShell>;
  const { club, subscribed } = info.data!;
  const done = stop.isSuccess || !subscribed;
  return (
    <GuestShell color={club.brandColor} demo={club.isDemo}>
      <Card className="p-6 text-center sm:p-8">
        {done ? (
          <>
            <h1 className="text-2xl font-bold text-slate-900" role="status">You are unsubscribed</h1>
            <p className="mt-2 text-slate-600">You will not get any more emails from {club.name}.</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Unsubscribe from {club.name} emails?</h1>
            <p className="mt-2 text-slate-600">You will stop getting {club.clubName} news and offers by email.</p>
            {stop.isError && <p role="alert" className="mt-3 text-sm text-red-700">{errorMessage(stop.error)}</p>}
            <Button className="mt-6" size="lg" loading={stop.isPending} onClick={() => stop.mutate()}>
              Yes, unsubscribe me
            </Button>
          </>
        )}
      </Card>
    </GuestShell>
  );
}
