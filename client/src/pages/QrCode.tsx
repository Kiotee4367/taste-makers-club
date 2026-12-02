import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Copy, Download, Printer } from "lucide-react";
import type { Staff } from "@shared/schema";
import { SIGNUP_SOURCES, staffScript } from "@shared/content";
import { useMe } from "@/lib/api";
import { Button, Card, CardBody, CardHeader, Field, Input, Loading, PageHeader, Select, useToast } from "@/components/ui";

export default function QrCodePage() {
  const me = useMe();
  const toast = useToast();
  const team = useQuery<{ staff: Staff[] }>({ queryKey: ["/api/staff"] });
  const [source, setSource] = useState("table-tent");
  const [custom, setCustom] = useState("");
  const [staffId, setStaffId] = useState("");
  const [image, setImage] = useState("");
  const r = me.data?.restaurant;

  const url = useMemo(() => {
    if (!r) return "";
    const link = new URL(`/join/${r.slug}`, window.location.origin);
    const src = source === "custom" ? custom.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : source;
    if (src) link.searchParams.set("src", src);
    if (staffId) link.searchParams.set("staff", staffId);
    return link.toString();
  }, [r, source, custom, staffId]);

  useEffect(() => {
    if (!url) return;
    let live = true;
    QRCode.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: "M" }).then((data) => live && setImage(data));
    return () => {
      live = false;
    };
  }, [url]);

  if (!r) return <Loading />;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      toast("Could not copy. Select the link and copy it by hand.", "error");
    }
  };

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="QR code and table cards"
          description="Guests scan the code with their phone camera and land on your sign-up form. Make one code for each spot so you can see which works best."
        />
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <Card>
            <CardHeader title="1. Choose where this code will go" />
            <CardBody className="space-y-4">
              <Field label="Location">
                {(p) => (
                  <Select {...p} value={source} onChange={(e) => setSource(e.target.value)}>
                    {SIGNUP_SOURCES.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                    <option value="custom">Something else (type a short name)</option>
                  </Select>
                )}
              </Field>
              {source === "custom" && (
                <Field label="Short name" hint="For example the name of a newspaper for a sponsored article. This is how sign-ups from it are counted.">
                  {(p) => <Input {...p} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="reno-news-article" />}
                </Field>
              )}
              <Field label="Credit sign-ups to a team member (optional)" hint="Give each server their own card and the Team page counts their sign-ups.">
                {(p) => (
                  <Select {...p} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                    <option value="">Nobody in particular</option>
                    {team.data?.staff.filter((s) => s.active).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Sign-up link" hint="You can also put this link on your website or online ordering page.">
                {(p) => <Input {...p} readOnly value={url} onFocus={(e) => e.currentTarget.select()} />}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={copy}><Copy className="h-4 w-4" aria-hidden /> Copy link</Button>
                <a href={image} download={`${r.slug}-qr-${source === "custom" ? "custom" : source}.png`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                  <Download className="h-4 w-4" aria-hidden /> Download QR image
                </a>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="2. Print your table card" description="Prints one card per page. Cut it out and slip it into a table tent or check presenter." action={<Button onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print</Button>} />
            <CardBody>
              <TableCard clubName={r.clubName} restaurant={r.name} reward={r.welcomeReward} image={image} color={r.brandColor} />
            </CardBody>
          </Card>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Put the ask everywhere guests pause" />
            <CardBody>
              <ul className="grid list-disc gap-x-6 gap-y-2 pl-5 text-sm text-slate-700 sm:grid-cols-2">
                {["The host stand", "Tables", "The check presenter", "The bar", "Takeout bags", "Your online ordering page"].map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <p className="mt-4 text-sm leading-6 text-slate-600">Keep paper sign-up cards and pens for guests who prefer them, and enter the cards within 24 hours on the Members page.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="The 10-second ask" description="Friendly beats pushy." />
            <CardBody>
              <blockquote className="rounded-lg bg-blue-50 p-4 text-slate-800">"{staffScript(r.clubName, r.welcomeReward)}"</blockquote>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Only this card shows on paper. */}
      <div className="print-only">
        <TableCard clubName={r.clubName} restaurant={r.name} reward={r.welcomeReward} image={image} color={r.brandColor} />
      </div>
    </>
  );
}

function TableCard({ clubName, restaurant, reward, image, color }: { clubName: string; restaurant: string; reward: string; image: string; color: string }) {
  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-2xl border-2 bg-white text-center" style={{ borderColor: color }}>
      <div className="px-5 py-4 text-white" style={{ backgroundColor: color }}>
        <p className="text-xs font-semibold uppercase tracking-widest opacity-90">{restaurant}</p>
        <p className="mt-1 text-2xl font-bold leading-tight">Join the {clubName}</p>
      </div>
      <div className="px-5 py-5">
        <p className="text-base font-semibold leading-snug text-slate-900">Get {reward}</p>
        <p className="mt-1 text-sm text-slate-600">plus first word on new dishes, themed dinners and members-only offers.</p>
        {image ? <img src={image} alt="QR code that opens the club sign-up form" className="mx-auto mt-4 h-48 w-48" /> : <div className="mx-auto mt-4 h-48 w-48 rounded bg-slate-100" />}
        <p className="mt-3 text-sm font-medium text-slate-800">Scan with your phone camera</p>
        <p className="mt-1 text-xs text-slate-500">Or ask your server for a paper card.</p>
      </div>
    </div>
  );
}
