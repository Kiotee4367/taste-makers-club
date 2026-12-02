import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { ChevronLeft, ChevronRight, Download, Mail, MessageSquare, Search, Upload, UserPlus, Users } from "lucide-react";
import {
  DINING_FREQUENCIES,
  EMAIL_CONSENT_TEXT,
  FREQUENCY_LABELS,
  memberSchema,
  smsConsentText,
  type Member,
  type Restaurant,
  type Reward,
  type Staff,
  type Visit,
} from "@shared/schema";
import { SIGNUP_SOURCES } from "@shared/content";
import { ApiError, api, refreshAll, useMe } from "@/lib/api";
import { MONTHS, birthdayLabel, dateTime, formatPhone, fullName, money, parseCsv, shortDate } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Loading,
  Modal,
  Notice,
  PageHeader,
  Select,
  Textarea,
  buttonClass,
  errorMessage,
  useToast,
} from "@/components/ui";

type MemberForm = z.infer<typeof memberSchema>;
type MembersResponse = { items: Member[]; total: number; page: number; pageSize: number };
type StaffResponse = { staff: Staff[] };
type MemberDetail = {
  member: Member;
  visits: Visit[];
  rewards: Reward[];
  messages: { id: number; channel: string; subject: string | null; status: string; createdAt: string; clickedAt: string | null; automationType: string | null }[];
};
type ImportResult = { added: number; duplicates: number; skipped: number; problems: string[] };

const REWARD_LABELS: Record<string, string> = { welcome: "Welcome reward", visit_goal: "Visit reward", birthday: "Birthday reward", offer: "Campaign offer" };
const AUTOMATION_LABELS: Record<string, string> = { welcome: "Welcome message", birthday: "Birthday offer", visit_goal: "Visit reward message" };

function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** Puts a server error next to the right field when the server names one. */
function applyServerError(err: unknown, form: UseFormReturn<MemberForm>, setGeneral: (message: string) => void) {
  const fields = ["firstName", "lastName", "email", "phone", "birthMonth", "birthDay", "favoriteDish", "heardAbout", "notes"] as const;
  const field = err instanceof ApiError ? fields.find((f) => f === err.field) : undefined;
  if (field) form.setError(field, { message: errorMessage(err) });
  else setGeneral(errorMessage(err));
}

/* ------------------------------ Shared form fields ------------------------------ */

function MemberFields({ form, restaurant, consentNote }: { form: UseFormReturn<MemberForm>; restaurant: Restaurant; consentNote: string }) {
  const { register, formState } = form;
  const e = formState.errors;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" required error={e.firstName?.message}>
          {(p) => <Input {...p} autoComplete="off" {...register("firstName")} />}
        </Field>
        <Field label="Last name" error={e.lastName?.message}>
          {(p) => <Input {...p} autoComplete="off" {...register("lastName")} />}
        </Field>
        <Field label="Email" error={e.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="off" {...register("email")} />}
        </Field>
        <Field label="Mobile number" error={e.phone?.message} hint="10 digits, US numbers">
          {(p) => <Input {...p} type="tel" autoComplete="off" {...register("phone")} />}
        </Field>
        <Field label="Birthday month" error={e.birthMonth?.message}>
          {(p) => (
            <Select {...p} {...register("birthMonth")}>
              <option value="">Not given</option>
              {MONTHS.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Birthday day" error={e.birthDay?.message}>
          {(p) => (
            <Select {...p} {...register("birthDay")}>
              <option value="">Not given</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Favorite dish" error={e.favoriteDish?.message}>
          {(p) => <Input {...p} {...register("favoriteDish")} />}
        </Field>
        <Field label="How often do they dine with you?" error={e.diningFrequency?.message}>
          {(p) => (
            <Select {...p} {...register("diningFrequency")}>
              <option value="">Not given</option>
              {DINING_FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {FREQUENCY_LABELS[f]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Where do they call home?" error={e.residency?.message}>
          {(p) => (
            <Select {...p} {...register("residency")}>
              <option value="">Not given</option>
              <option value="local">{restaurant.localAreaLabel}</option>
              <option value="visitor">{restaurant.visitorLabel}</option>
            </Select>
          )}
        </Field>
        <Field label="How did they hear about you?" error={e.heardAbout?.message}>
          {(p) => <Input {...p} {...register("heardAbout")} />}
        </Field>
      </div>

      <fieldset className="mt-5 rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-900">Contact permission</legend>
        <p className="mb-3 text-sm text-slate-600">{consentNote}</p>
        <div className="space-y-3">
          <Checkbox label={EMAIL_CONSENT_TEXT} {...register("emailConsent")} />
          <Checkbox label={smsConsentText(restaurant.name)} {...register("smsConsent")} />
        </div>
        {e.emailConsent?.message && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {e.emailConsent.message}
          </p>
        )}
      </fieldset>
    </>
  );
}

/* ------------------------------ Add a paper card ------------------------------ */

function AddMemberForm({ restaurant, onAdded, onClose }: { restaurant: Restaurant; onAdded: (result: { member: Member; reward: Reward }) => void; onClose: () => void }) {
  const staffQuery = useQuery<StaffResponse>({ queryKey: ["/api/staff"] });
  const [general, setGeneral] = useState<string | null>(null);
  const form = useForm<MemberForm>({
    resolver: zodResolver(memberSchema),
    defaultValues: { firstName: "", emailConsent: false, smsConsent: false, entryMethod: "paper" },
  });
  const save = useMutation({
    mutationFn: (values: MemberForm) => api<{ member: Member; reward: Reward }>("POST", "/api/members", values),
    onSuccess: (data) => {
      refreshAll();
      onAdded(data);
    },
    onError: (err) => applyServerError(err, form, setGeneral),
  });
  const activeStaff = (staffQuery.data?.staff ?? []).filter((s) => s.active);

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setGeneral(null);
        save.mutate(values);
      })}
    >
      <MemberFields form={form} restaurant={restaurant} consentNote="Tick only the boxes the guest ticked on their card. No tick means no messages." />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Signed up by" hint="Counts toward the team leaderboard">
          {(p) => (
            <Select {...p} {...form.register("staffId")}>
              <option value="">Not sure</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Where was the card picked up?">
          {(p) => (
            <Select {...p} {...form.register("source")}>
              <option value="">Not sure</option>
              {SIGNUP_SOURCES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label="Notes" className="mt-4" error={form.formState.errors.notes?.message}>
        {(p) => <Textarea {...p} className="min-h-[72px]" {...form.register("notes")} />}
      </Field>
      {general && (
        <Notice tone="red" className="mt-4">
          {general}
        </Notice>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          Add member
        </Button>
      </div>
    </form>
  );
}

function AddMemberModal({ open, onClose, restaurant }: { open: boolean; onClose: () => void; restaurant: Restaurant }) {
  const [formKey, setFormKey] = useState(0);
  const [added, setAdded] = useState<{ member: Member; reward: Reward } | null>(null);
  const close = () => {
    setAdded(null);
    setFormKey((k) => k + 1);
    onClose();
  };
  return (
    <Modal open={open} onClose={close} wide title="Add a member" description="Enter a paper sign-up card. Try to enter cards within 24 hours.">
      {added ? (
        <div className="space-y-4">
          <Notice tone="green" title={`${fullName(added.member)} is now a member.`}>
            Their welcome reward is {added.reward.description}. Reward code: <span className="font-mono font-semibold">{added.reward.code}</span>
            <br />
            If your welcome message is turned on, it goes out on the channels they allowed.
          </Notice>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Done
            </Button>
            <Button
              onClick={() => {
                setAdded(null);
                setFormKey((k) => k + 1);
              }}
            >
              Add another card
            </Button>
          </div>
        </div>
      ) : (
        <AddMemberForm key={formKey} restaurant={restaurant} onAdded={setAdded} onClose={close} />
      )}
    </Modal>
  );
}

/* ------------------------------ CSV import ------------------------------ */

type ImportRow = Record<string, string | number>;
type Target = "firstName" | "lastName" | "fullName" | "email" | "phone" | "birthday" | "birthMonth" | "birthDay" | "favoriteDish" | "residency" | "heardAbout" | "diningFrequency";

const HEADER_TARGETS: Record<string, Target> = {
  firstname: "firstName", first: "firstName", fname: "firstName", givenname: "firstName",
  lastname: "lastName", last: "lastName", lname: "lastName", surname: "lastName", familyname: "lastName",
  name: "fullName", fullname: "fullName", guest: "fullName", guestname: "fullName", customer: "fullName", customername: "fullName",
  email: "email", emailaddress: "email",
  phone: "phone", phonenumber: "phone", mobile: "phone", mobilenumber: "phone", mobilephone: "phone", cell: "phone", cellphone: "phone", telephone: "phone",
  birthday: "birthday", birthdate: "birthday", dob: "birthday", dateofbirth: "birthday", bday: "birthday",
  birthmonth: "birthMonth", birthdaymonth: "birthMonth",
  birthdayday: "birthDay", dayofbirth: "birthDay",
  favoritedish: "favoriteDish", favouritedish: "favoriteDish", favorite: "favoriteDish", favdish: "favoriteDish", dish: "favoriteDish",
  home: "residency", residency: "residency", residence: "residency", localorvisitor: "residency",
  heardabout: "heardAbout", howdidyouhear: "heardAbout", howdidyouhearaboutus: "heardAbout", referral: "heardAbout",
  diningfrequency: "diningFrequency", frequency: "diningFrequency",
};

const TARGET_LABELS: Record<Target, string> = {
  firstName: "First name", lastName: "Last name", fullName: "Full name", email: "Email", phone: "Mobile number", birthday: "Birthday",
  birthMonth: "Birthday month", birthDay: "Birthday day", favoriteDish: "Favorite dish", residency: "Local or visitor", heardAbout: "How they heard about you",
  diningFrequency: "Dining frequency",
};

function monthNumber(value: string): number | null {
  const n = Number(value);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  const index = MONTHS.findIndex((m) => value.length >= 3 && m.toLowerCase().startsWith(value.toLowerCase().slice(0, 3)));
  return index >= 0 ? index + 1 : null;
}

function parseBirthday(value: string): { month: number; day: number } | null {
  let month: number | null = null;
  let day: number | null = null;
  const iso = value.match(/^\d{4}-(\d{1,2})-(\d{1,2})/);
  const numeric = value.match(/^(\d{1,2})[/\-.](\d{1,2})/);
  const named = value.match(/^([a-z]{3,9})\.?\s+(\d{1,2})/i);
  if (iso) [month, day] = [Number(iso[1]), Number(iso[2])];
  else if (numeric) [month, day] = [Number(numeric[1]), Number(numeric[2])];
  else if (named) [month, day] = [monthNumber(named[1]), Number(named[2])];
  if (!month || !day || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { month, day };
}

function readImport(text: string) {
  const table = parseCsv(text);
  const headers = table[0] ?? [];
  const targets = headers.map((header) => HEADER_TARGETS[header.toLowerCase().replace(/[^a-z0-9]/g, "")] ?? null);
  const rows: ImportRow[] = table.slice(1).map((cells) => {
    const row: ImportRow = {};
    targets.forEach((target, i) => {
      const value = (cells[i] ?? "").trim();
      if (!target || !value) return;
      if (target === "fullName") {
        if (row.firstName) return;
        const [first, ...rest] = value.split(/\s+/);
        row.firstName = first;
        if (rest.length && !row.lastName) row.lastName = rest.join(" ");
      } else if (target === "birthday") {
        const parsed = parseBirthday(value);
        if (parsed) {
          row.birthMonth = parsed.month;
          row.birthDay = parsed.day;
        }
      } else if (target === "birthMonth") {
        const month = monthNumber(value);
        if (month) row.birthMonth = month;
      } else if (target === "birthDay") {
        const day = Number(value);
        if (Number.isInteger(day) && day >= 1 && day <= 31) row.birthDay = day;
      } else if (target === "residency") {
        if (/visit|tourist|travel/i.test(value)) row.residency = "visitor";
        else if (/local|resident|nearby|live/i.test(value)) row.residency = "local";
      } else if (target === "diningFrequency") {
        const match = DINING_FREQUENCIES.find((f) => f === value.toLowerCase() || FREQUENCY_LABELS[f].toLowerCase() === value.toLowerCase());
        if (match) row.diningFrequency = match;
      } else {
        row[target] = value;
      }
    });
    return row;
  });
  return {
    rows,
    recognized: [...new Set(targets.filter((t): t is Target => t !== null).map((t) => TARGET_LABELS[t]))],
    ignored: headers.filter((_, i) => !targets[i]).map((h) => h.trim()).filter(Boolean),
    hasName: targets.includes("firstName") || targets.includes("fullName"),
  };
}

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ReturnType<typeof readImport> | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [emailPermission, setEmailPermission] = useState(false);
  const [smsPermission, setSmsPermission] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const upload = useMutation({
    mutationFn: () => api<ImportResult>("POST", "/api/members/import", { rows: parsed?.rows ?? [], emailPermission, smsPermission }),
    onSuccess: (data) => {
      setResult(data);
      refreshAll();
    },
  });

  const reset = () => {
    setFileName("");
    setParsed(null);
    setFileError(null);
    setEmailPermission(false);
    setSmsPermission(false);
    setResult(null);
    upload.reset();
  };
  const close = () => {
    reset();
    onClose();
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setParsed(null);
    setFileError(null);
    setResult(null);
    upload.reset();
    if (!file) return;
    setFileName(file.name);
    try {
      const data = readImport(await file.text());
      if (data.rows.length === 0) setFileError("That file has no guest rows. The first row should be column names, with one guest per row below it.");
      else if (!data.hasName) setFileError('We could not find a first name column. Name the column "First name" (or "Name") and try again.');
      else if (data.rows.length > 5000) setFileError(`That file has ${data.rows.length.toLocaleString()} rows. Import up to 5,000 rows at a time.`);
      else setParsed(data);
    } catch {
      setFileError("We could not read that file. Save it as a CSV file and try again.");
    }
  };

  const withEmail = parsed?.rows.filter((r) => r.email).length ?? 0;
  const withPhone = parsed?.rows.filter((r) => r.phone).length ?? 0;

  return (
    <Modal open={open} onClose={close} wide title="Import members from a CSV file" description="Bring in a guest list you already have, such as an export from your POS or a spreadsheet.">
      {result ? (
        <div className="space-y-4">
          <Notice tone={result.added > 0 ? "green" : "amber"} title={`${result.added.toLocaleString()} member${result.added === 1 ? "" : "s"} added.`}>
            {result.duplicates > 0 && <p>{result.duplicates.toLocaleString()} already on your list, so they were left as they are.</p>}
            {result.skipped > 0 && (
              <p>
                {result.skipped.toLocaleString()} row{result.skipped === 1 ? "" : "s"} skipped.
              </p>
            )}
            <p>Imported guests do not get a welcome reward, since they joined before.</p>
          </Notice>
          {result.problems.length > 0 && (
            <Notice tone="amber" title="Rows that need a look">
              <ul className="list-disc pl-5">
                {result.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </Notice>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={reset}>
              Import another file
            </Button>
            <Button onClick={close}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <Field
            label="CSV file"
            error={fileError ?? undefined}
            hint="The first row must be column names. We look for: first name (or name), last name, email, mobile, birthday (like 3/14), favorite dish."
          >
            {(p) => (
              <input
                {...p}
                type="file"
                accept=".csv,text/csv"
                onChange={onFile}
                className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
              />
            )}
          </Field>

          {parsed && (
            <>
              <Notice tone="blue" title={`${fileName}: ${parsed.rows.length.toLocaleString()} guest${parsed.rows.length === 1 ? "" : "s"} found`}>
                <p>
                  {withEmail.toLocaleString()} with an email, {withPhone.toLocaleString()} with a mobile number.
                </p>
                <p>Columns we will use: {parsed.recognized.join(", ")}.</p>
                {parsed.ignored.length > 0 && <p>Columns we will skip: {parsed.ignored.join(", ")}.</p>}
              </Notice>

              <fieldset className="rounded-lg border border-slate-200 p-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">Permission to contact these guests</legend>
                <p className="mb-3 text-sm text-slate-600">
                  Only tick a box if it is true for every guest in this file. Guests without permission are still imported, but they will not get messages. This is general
                  information, not legal advice.
                </p>
                <div className="space-y-3">
                  <Checkbox label="I have permission to email these guests" checked={emailPermission} onChange={(ev) => setEmailPermission(ev.target.checked)} />
                  <Checkbox
                    label="I have written consent on file to text these guests. Marketing texts require prior express written consent."
                    checked={smsPermission}
                    onChange={(ev) => setSmsPermission(ev.target.checked)}
                  />
                </div>
              </fieldset>
            </>
          )}

          {upload.isError && <Notice tone="red">{errorMessage(upload.error)}</Notice>}

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button disabled={!parsed} loading={upload.isPending} onClick={() => upload.mutate()}>
              {parsed ? `Import ${parsed.rows.length.toLocaleString()} guest${parsed.rows.length === 1 ? "" : "s"}` : "Import"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------ Member detail ------------------------------ */

function EditMemberForm({ member, restaurant, onDone }: { member: Member; restaurant: Restaurant; onDone: () => void }) {
  const toast = useToast();
  const [general, setGeneral] = useState<string | null>(null);
  const form = useForm<MemberForm>({
    resolver: zodResolver(memberSchema),
    defaultValues: {
      firstName: member.firstName,
      lastName: member.lastName ?? "",
      email: member.email ?? "",
      phone: formatPhone(member.phone),
      birthMonth: member.birthMonth ?? undefined,
      birthDay: member.birthDay ?? undefined,
      favoriteDish: member.favoriteDish ?? "",
      diningFrequency: (member.diningFrequency as MemberForm["diningFrequency"]) ?? undefined,
      residency: (member.residency as MemberForm["residency"]) ?? undefined,
      heardAbout: member.heardAbout ?? "",
      emailConsent: member.emailConsent,
      smsConsent: member.smsConsent,
      notes: member.notes ?? "",
      entryMethod: member.entryMethod as MemberForm["entryMethod"],
    },
  });
  const save = useMutation({
    mutationFn: (values: MemberForm) => api<Member>("PATCH", `/api/members/${member.id}`, values),
    onSuccess: () => {
      refreshAll();
      toast("Member saved");
      onDone();
    },
    onError: (err) => applyServerError(err, form, setGeneral),
  });
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setGeneral(null);
        save.mutate(values);
      })}
    >
      <MemberFields form={form} restaurant={restaurant} consentNote="Only tick a box if the guest gave that permission. Untick a box if they asked you to stop." />
      <Field label="Notes" className="mt-4" error={form.formState.errors.notes?.message}>
        {(p) => <Textarea {...p} className="min-h-[72px]" {...form.register("notes")} />}
      </Field>
      {general && (
        <Notice tone="red" className="mt-4">
          {general}
        </Notice>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{children || <span className="text-slate-400">Not given</span>}</dd>
    </div>
  );
}

function rewardStatus(reward: Reward) {
  if (reward.redeemedAt) return <Badge tone="green">Used {shortDate(reward.redeemedAt)}</Badge>;
  if (reward.expiresAt && new Date(reward.expiresAt) < new Date()) return <Badge tone="slate">Expired</Badge>;
  return <Badge tone="blue">Ready to use</Badge>;
}

function messageStatus(status: string) {
  if (status === "sent") return <Badge tone="green">Sent</Badge>;
  if (status === "simulated") return <Badge tone="amber">Simulated, not sent</Badge>;
  return <Badge tone="red">Failed</Badge>;
}

function MemberDetailModal({ id, onClose, restaurant }: { id: number | null; onClose: () => void; restaurant: Restaurant }) {
  const toast = useToast();
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const detail = useQuery<MemberDetail>({ queryKey: [`/api/members/${id}`], enabled: id !== null });
  useEffect(() => setMode("view"), [id]);

  const remove = useMutation({
    mutationFn: () => api("DELETE", `/api/members/${id}`),
    onSuccess: () => {
      toast("Member deleted");
      onClose();
      refreshAll();
    },
  });

  const member = detail.data?.member;
  return (
    <Modal open={id !== null} onClose={onClose} wide title={member ? fullName(member) : "Member"} description={member ? `Member since ${shortDate(member.createdAt)}` : undefined}>
      {detail.isLoading && <Loading />}
      {detail.isError && <ErrorState error={detail.error} onRetry={() => detail.refetch()} />}
      {detail.data && member && mode === "edit" && <EditMemberForm member={member} restaurant={restaurant} onDone={() => setMode("view")} />}
      {detail.data && member && mode !== "edit" && (
        <div className="space-y-6">
          <dl className="grid gap-4 sm:grid-cols-3">
            <DetailRow label="Email">{member.email}</DetailRow>
            <DetailRow label="Mobile">{formatPhone(member.phone)}</DetailRow>
            <DetailRow label="Birthday">{birthdayLabel(member.birthMonth, member.birthDay)}</DetailRow>
            <DetailRow label="Favorite dish">{member.favoriteDish}</DetailRow>
            <DetailRow label="Dines with you">{member.diningFrequency ? FREQUENCY_LABELS[member.diningFrequency as keyof typeof FREQUENCY_LABELS] : ""}</DetailRow>
            <DetailRow label="Home">{member.residency === "local" ? restaurant.localAreaLabel : member.residency === "visitor" ? restaurant.visitorLabel : ""}</DetailRow>
            <DetailRow label="Visits">
              {member.visitCount} of {restaurant.visitGoal}
              {member.lastVisitAt ? `, last on ${shortDate(member.lastVisitAt)}` : ""}
            </DetailRow>
            <DetailRow label="Permission">
              <span className="flex flex-wrap gap-1.5">
                {member.emailConsent && <Badge tone="blue">Email</Badge>}
                {member.smsConsent && <Badge tone="purple">Text</Badge>}
                {!member.emailConsent && !member.smsConsent && <Badge>No messages</Badge>}
              </span>
            </DetailRow>
            <DetailRow label="Heard about you">{member.heardAbout}</DetailRow>
          </dl>
          {member.notes && (
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Notes</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{member.notes}</p>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Rewards</h3>
            {detail.data.rewards.length === 0 ? (
              <p className="mt-1 text-sm text-slate-500">No rewards yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {detail.data.rewards.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium text-slate-900">{REWARD_LABELS[r.type] ?? r.type}:</span> {r.description}{" "}
                      <span className="font-mono text-xs text-slate-500">{r.code}</span>
                    </span>
                    {rewardStatus(r)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent visits</h3>
              {detail.data.visits.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">No visits logged yet.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-slate-700">
                  {detail.data.visits.map((v) => (
                    <li key={v.id} className="flex justify-between gap-3">
                      <span>{shortDate(v.visitedAt)}</span>
                      <span className="text-slate-500">{v.amountCents !== null ? money(v.amountCents, 2) : "No amount"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent messages</h3>
              {detail.data.messages.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">No messages yet.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm text-slate-700">
                  {detail.data.messages.map((m) => (
                    <li key={m.id}>
                      <p className="font-medium text-slate-900">
                        {m.channel === "email" ? "Email" : "Text"}:{" "}
                        {m.subject ?? (m.automationType ? AUTOMATION_LABELS[m.automationType] ?? "Automated message" : "Campaign message")}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {dateTime(m.createdAt)} {messageStatus(m.status)} {m.clickedAt && <Badge tone="green">Clicked</Badge>}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {mode === "delete" ? (
            <Notice tone="red" title={`Delete ${fullName(member)}?`}>
              <p>This removes their visits, rewards and message history. It cannot be undone.</p>
              {remove.isError && <p className="mt-1 font-medium">{errorMessage(remove.error)}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="danger" size="sm" loading={remove.isPending} onClick={() => remove.mutate()}>
                  Yes, delete this member
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setMode("view")}>
                  Keep member
                </Button>
              </div>
            </Notice>
          ) : (
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
              <Button variant="danger" onClick={() => setMode("delete")}>
                Delete member
              </Button>
              <Button onClick={() => setMode("edit")}>Edit details</Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------ Page ------------------------------ */

export default function Members() {
  const me = useMe();
  const restaurant = me.data?.restaurant;
  const [search, setSearch] = useState("");
  const [residency, setResidency] = useState("");
  const [stage, setStage] = useState("");
  const [consent, setConsent] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const q = useDebounced(search.trim());

  useEffect(() => setPage(1), [q, residency, stage, consent]);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (residency) params.set("residency", residency);
  if (stage) params.set("stage", stage);
  if (consent) params.set("consent", consent);
  params.set("page", String(page));
  const list = useQuery<MembersResponse>({ queryKey: [`/api/members?${params.toString()}`], placeholderData: keepPreviousData });

  if (!restaurant) return <Loading />;

  const filtered = Boolean(q || residency || stage || consent);
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const first = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const last = data ? Math.min(data.total, data.page * data.pageSize) : 0;
  const clearFilters = () => {
    setSearch("");
    setResidency("");
    setStage("");
    setConsent("");
  };

  return (
    <>
      <PageHeader
        title="Members"
        description="Your guest list: names, contact details, birthdays and favorite dishes, gathered with permission. Own the list, and you own the relationship."
        action={
          <>
            <a href="/api/members/export.csv" download className={buttonClass("secondary")}>
              <Download className="h-4 w-4" aria-hidden />
              Export CSV
            </a>
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden />
              Import CSV
            </Button>
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus className="h-4 w-4" aria-hidden />
              Add member
            </Button>
          </>
        }
      />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden />
            <Input aria-label="Search members" placeholder="Search name, email, phone or dish" className="pl-9" value={search} onChange={(ev) => setSearch(ev.target.value)} />
          </div>
          <Select aria-label="Filter by home" value={residency} onChange={(ev) => setResidency(ev.target.value)}>
            <option value="">Locals and visitors</option>
            <option value="local">Locals only</option>
            <option value="visitor">Visitors only</option>
          </Select>
          <Select aria-label="Filter by visits" value={stage} onChange={(ev) => setStage(ev.target.value)}>
            <option value="">Any number of visits</option>
            <option value="new">New (one visit or fewer)</option>
            <option value="almost">One visit away from the reward</option>
            <option value="regulars">Regulars ({restaurant.visitGoal} visits or more)</option>
          </Select>
          <Select aria-label="Filter by permission" value={consent} onChange={(ev) => setConsent(ev.target.value)}>
            <option value="">Any permission</option>
            <option value="email">Can be emailed</option>
            <option value="sms">Can be texted</option>
            <option value="none">No permission</option>
          </Select>
        </div>

        {list.isLoading && <Loading label="Loading members" />}
        {list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
        {data && data.total === 0 && !filtered && (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No members yet"
            action={
              <Button onClick={() => setAddOpen(true)}>
                <UserPlus className="h-4 w-4" aria-hidden />
                Add your first member
              </Button>
            }
          >
            Guests join by scanning your QR code. You can also enter paper cards here, or import a list you already have.
          </EmptyState>
        )}
        {data && data.total === 0 && filtered && (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No members match"
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear search and filters
              </Button>
            }
          >
            Try a different name, or remove a filter.
          </EmptyState>
        )}

        {data && data.total > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">Name</th>
                    <th scope="col" className="px-4 py-3">Contact</th>
                    <th scope="col" className="hidden px-4 py-3 md:table-cell">Favorite dish</th>
                    <th scope="col" className="hidden px-4 py-3 lg:table-cell">Birthday</th>
                    <th scope="col" className="px-4 py-3">Visits</th>
                    <th scope="col" className="px-4 py-3">Permission</th>
                    <th scope="col" className="hidden px-4 py-3 lg:table-cell">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((m) => (
                    <tr key={m.id} onClick={() => setDetailId(m.id)} className="cursor-pointer align-top hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <button type="button" className="rounded text-left font-semibold text-blue-700 hover:underline" aria-label={`Open ${fullName(m)}`}>
                          {fullName(m)}
                        </button>
                        {m.residency === "visitor" && <p className="mt-0.5 text-xs text-slate-500">Visitor</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {m.email && <p className="max-w-[220px] truncate">{m.email}</p>}
                        {m.phone && <p className="whitespace-nowrap text-slate-500">{formatPhone(m.phone)}</p>}
                      </td>
                      <td className="hidden px-4 py-3 text-slate-700 md:table-cell">{m.favoriteDish}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-700 lg:table-cell">{birthdayLabel(m.birthMonth, m.birthDay)}</td>
                      <td className="px-4 py-3">
                        <p className="whitespace-nowrap font-medium text-slate-900">
                          {m.visitCount} of {restaurant.visitGoal}
                        </p>
                        {m.visitCount >= restaurant.visitGoal ? (
                          <Badge tone="green">Regular</Badge>
                        ) : m.visitCount === restaurant.visitGoal - 1 ? (
                          <Badge tone="amber">One away</Badge>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex flex-wrap gap-1.5">
                          {m.emailConsent && (
                            <Badge tone="blue">
                              <Mail className="h-3 w-3" aria-hidden />
                              Email
                            </Badge>
                          )}
                          {m.smsConsent && (
                            <Badge tone="purple">
                              <MessageSquare className="h-3 w-3" aria-hidden />
                              Text
                            </Badge>
                          )}
                          {!m.emailConsent && !m.smsConsent && <Badge>None</Badge>}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">{shortDate(m.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
              <p className="text-sm text-slate-600" aria-live="polite">
                Showing {first.toLocaleString()} to {last.toLocaleString()} of {data.total.toLocaleString()} member{data.total === 1 ? "" : "s"}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  Previous
                </Button>
                <span className="text-sm text-slate-600">
                  Page {data.page} of {pages}
                </span>
                <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <AddMemberModal open={addOpen} onClose={() => setAddOpen(false)} restaurant={restaurant} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <MemberDetailModal id={detailId} onClose={() => setDetailId(null)} restaurant={restaurant} />
    </>
  );
}
