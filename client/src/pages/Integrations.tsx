import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { CheckCircle2, Mail, MessageSquare, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Input, Loading, Notice, PageHeader, errorMessage, useToast } from "@/components/ui";

type Status = {
  demo: boolean;
  email: { provider: "resend" | "mailchimp" | null; live: boolean };
  sms: { configured: boolean; live: boolean; webhookUrl: string };
  postalAddressSet: boolean;
};

function StatusBadge({ live }: { live: boolean }) {
  return live ? (
    <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Connected</Badge>
  ) : (
    <Badge tone="amber"><XCircle className="h-3.5 w-3.5" aria-hidden /> Not connected. Simulated.</Badge>
  );
}

const code = "rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800";

export default function Integrations() {
  const toast = useToast();
  const status = useQuery<Status>({ queryKey: ["/api/integrations"] });
  const [phone, setPhone] = useState("");
  const test = useMutation({
    mutationFn: (body: { channel: "email" | "sms"; phone?: string }) => api<{ to: string }>("POST", "/api/integrations/test", body),
    onSuccess: (r) => toast(`Test sent to ${r.to}`),
    onError: (e) => toast(errorMessage(e), "error"),
  });

  if (status.isLoading) return <Loading />;
  if (status.isError) return <ErrorState error={status.error} onRetry={() => status.refetch()} />;
  const s = status.data!;
  const providerName = s.email.provider === "resend" ? "Resend" : s.email.provider === "mailchimp" ? "Mailchimp Transactional" : null;

  return (
    <>
      <PageHeader title="Integrations" description="The delivery services that send your emails and texts. Until they are connected, messages are simulated: saved in the app, but not delivered to guests." />

      {s.demo && (
        <Notice tone="amber" className="mb-6">
          This is the demo restaurant. It never sends real messages, even when delivery services are connected.
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={<span className="flex items-center gap-2"><Mail className="h-5 w-5 text-blue-600" aria-hidden /> Email delivery</span>}
            description={providerName ? `Through ${providerName}` : "Resend or Mailchimp Transactional"}
            action={<StatusBadge live={s.email.live} />}
          />
          <CardBody className="space-y-4 text-sm leading-6 text-slate-700">
            {providerName ? (
              <p>Emails are sent through {providerName}. Every email automatically includes your postal address and an unsubscribe link.</p>
            ) : (
              <>
                <p>To send real emails, the person who hosts this app adds these settings on the server (never in the browser):</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><span className={code}>RESEND_API_KEY</span> or <span className={code}>MAILCHIMP_TRANSACTIONAL_API_KEY</span></li>
                  <li><span className={code}>EMAIL_FROM_ADDRESS</span>, an address on a domain you have verified with that service</li>
                </ul>
              </>
            )}
            {!s.postalAddressSet && (
              <Notice tone="amber">
                Add your postal address in{" "}
                <Link href="/settings" className="font-semibold underline underline-offset-2">Settings</Link>. The CAN-SPAM Act requires it in every marketing email, so emails cannot go out without it.
              </Notice>
            )}
            <Button variant="secondary" disabled={!s.email.live} loading={test.isPending && test.variables?.channel === "email"} onClick={() => test.mutate({ channel: "email" })}>
              Send a test email to me
            </Button>
            {!s.email.live && <p className="text-xs text-slate-500">The test button works once email delivery is connected.</p>}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={<span className="flex items-center gap-2"><MessageSquare className="h-5 w-5 text-blue-600" aria-hidden /> Text delivery</span>}
            description="Through Twilio"
            action={<StatusBadge live={s.sms.live} />}
          />
          <CardBody className="space-y-4 text-sm leading-6 text-slate-700">
            {s.sms.configured ? (
              <p>Texts are sent through Twilio, only to guests who gave written consent. Every text ends with "Reply STOP to opt out."</p>
            ) : (
              <>
                <p>To send real texts, the person who hosts this app adds these settings on the server (never in the browser):</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><span className={code}>TWILIO_ACCOUNT_SID</span></li>
                  <li><span className={code}>TWILIO_AUTH_TOKEN</span></li>
                  <li><span className={code}>TWILIO_FROM_NUMBER</span></li>
                </ul>
              </>
            )}
            <div>
              <p className="font-medium text-slate-900">Opt-out replies</p>
              <p>So the app can record STOP replies, paste this address into your Twilio number's "A message comes in" setting:</p>
              <p className={`${code} mt-1 block break-all`}>{s.sms.webhookUrl}</p>
            </div>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                test.mutate({ channel: "sms", phone });
              }}
            >
              <label className="min-w-[10rem] flex-1 text-xs font-medium text-slate-600">
                Your mobile number
                <Input type="tel" className="mt-1" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(775) 555-0123" disabled={!s.sms.live} />
              </label>
              <Button type="submit" variant="secondary" disabled={!s.sms.live} loading={test.isPending && test.variables?.channel === "sms"}>
                Send a test text
              </Button>
            </form>
            {!s.sms.live && <p className="text-xs text-slate-500">The test button works once text delivery is connected.</p>}
          </CardBody>
        </Card>
      </div>

      <Notice className="mt-6">
        Your delivery service passwords and keys are stored only on the server. They are never shown in this app or sent to the browser.
      </Notice>
    </>
  );
}
