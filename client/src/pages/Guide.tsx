import ReactMarkdown from "react-markdown";
import guide from "@/content/guide.md?raw";
import { PublicLayout } from "@/components/PublicLayout";
import { LinkButton } from "@/components/ui";

// The booklet escapes a few characters for its original format. Clean them up for the web.
const text = guide.replace(/\\([$|!_.\-[\]])/g, "$1");

export default function Guide() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <img src="/guide-cover.png" alt="Cover of the field guide" width={373} height={568} className="mx-auto w-56 rounded-lg shadow-xl" />
        <div className="prose-guide">
          <ReactMarkdown
            components={{
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noreferrer">
                  {children}
                </a>
              ),
            }}
          >
            {text}
          </ReactMarkdown>
        </div>
        <div className="mt-12 rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 p-8 text-center text-white">
          <h2 className="text-2xl font-bold">Ready to start your Taste Makers Club?</h2>
          <p className="mt-2 text-blue-50">The app does what this guide describes: the sign-up form, the QR code, the messages and the four numbers.</p>
          <LinkButton href="/register" size="lg" variant="secondary" className="mt-5 border-transparent text-blue-700">
            Start Free 14-Day Trial
          </LinkButton>
        </div>
      </article>
    </PublicLayout>
  );
}
