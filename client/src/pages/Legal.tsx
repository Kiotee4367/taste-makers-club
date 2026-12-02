import type { ReactNode } from "react";
import { PublicLayout } from "@/components/PublicLayout";
import { Notice } from "@/components/ui";

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
        <Notice tone="amber" title="Draft" className="mt-6">
          This page is a plain-language starting draft, not legal advice. Have your attorney review and replace it before you launch.
        </Notice>
        <div className="prose-guide">{children}</div>
      </article>
    </PublicLayout>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>What we collect</h2>
      <p>When a guest joins a restaurant's club, we store what they enter on the sign-up form: name, email, mobile number, birthday (month and day), favorite dish, and their choices about email and text messages. We also record visits and rewards that the restaurant's staff log.</p>
      <h2>How it is used</h2>
      <p>Each restaurant uses its own guest list to send news and offers to guests who gave permission. We do not sell guest contacts, and one restaurant cannot see another restaurant's list.</p>
      <h2>Your choices</h2>
      <ul>
        <li>Every email has an unsubscribe link.</li>
        <li>Reply STOP to any text to stop texts.</li>
        <li>Ask the restaurant to correct or delete your details at any time.</li>
      </ul>
      <h2>Service providers</h2>
      <p>Emails and texts are delivered through third-party delivery services, which receive the address or number needed to deliver each message.</p>
      <h2>Contact</h2>
      <p>Questions about this policy can be sent to <a href="mailto:emanuel@strategicemarketing.com">emanuel@strategicemarketing.com</a>.</p>
    </LegalPage>
  );
}

export function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <h2>The service</h2>
      <p>Taste Makers Club gives restaurants tools to build a guest list with permission, send email and text messages, and track rewards and visits.</p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>Only add or import guests who gave you permission to contact them.</li>
        <li>Only text guests who gave written consent, and honor every opt-out.</li>
        <li>Include accurate sender details and your postal address in marketing email.</li>
        <li>Do not offer rewards in exchange for reviews.</li>
      </ul>
      <h2>Plans and trial</h2>
      <p>Plans are month to month after a 14-day free trial. You can export your member list at any time.</p>
      <h2>No legal advice</h2>
      <p>Compliance information in the app and field guide is general information. Have your attorney review your sign-up form and message program.</p>
    </LegalPage>
  );
}
