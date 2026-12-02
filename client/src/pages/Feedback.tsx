import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, MessageSquareHeart, MessagesSquare, Star } from "lucide-react";
import { useMe } from "@/lib/api";
import { cn, fullName, shortDate } from "@/lib/utils";
import { Badge, Card, CardBody, CardHeader, EmptyState, ErrorState, LinkButton, Loading, Notice, PageHeader, Stat } from "@/components/ui";

type FeedbackData = {
  count: number;
  average: number | null;
  distribution: { rating: number; n: number }[];
  responses: { response: { id: number; rating: number; comment: string | null; createdAt: string }; firstName: string | null; lastName: string | null }[];
  reviewUrl: string | null;
};

const GOOGLE_POLICY_URL = "https://support.google.com/contributionpolicy/answer/7400114";
const BRIGHTLOCAL_URL = "https://www.brightlocal.com/research/local-consumer-review-survey/";

function Stars({ rating, size = "h-4 w-4" }: { rating: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn(size, n <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-slate-300")} aria-hidden />
      ))}
    </span>
  );
}

const inlineLink = "font-semibold text-blue-700 underline underline-offset-2";

export default function Feedback() {
  const me = useMe();
  const feedback = useQuery<FeedbackData>({ queryKey: ["/api/feedback"] });
  const data = feedback.data;
  const isDemo = me.data?.restaurant.isDemo;

  return (
    <>
      <PageHeader
        title="Feedback and reviews"
        description="Your member list is your fastest feedback line. Ask two quick questions after a visit, fix what guests tell you, then invite every member to leave an honest review."
      />

      {feedback.isLoading ? (
        <Loading label="Loading feedback" />
      ) : feedback.isError ? (
        <ErrorState error={feedback.error} onRetry={() => feedback.refetch()} />
      ) : data ? (
        <div className="space-y-6">
          {isDemo && data.count > 0 && <Notice tone="amber">These are sample responses for the demo restaurant. They are not from real guests.</Notice>}

          <div className="grid gap-4 sm:grid-cols-3">
            <Stat
              label="Average rating"
              value={data.average !== null ? data.average.toFixed(1) : "No data yet"}
              sub={data.average !== null ? <Stars rating={data.average} /> : "Out of 5, from your survey"}
              icon={<Star className="h-5 w-5" aria-hidden />}
            />
            <Stat
              label="Survey responses"
              value={data.count.toLocaleString()}
              sub="From your own two-question survey"
              icon={<MessagesSquare className="h-5 w-5" aria-hidden />}
            />
            <Stat
              label="Google review link"
              value={data.reviewUrl ? "Ready" : "Not set"}
              sub={
                data.reviewUrl ? (
                  <a href={data.reviewUrl} target="_blank" rel="noreferrer" className={cn(inlineLink, "inline-flex items-center gap-1")}>
                    Open your review page
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ) : (
                  <Link href="/settings" className={inlineLink}>
                    Add it in Settings
                  </Link>
                )
              }
              icon={<MessageSquareHeart className="h-5 w-5" aria-hidden />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
            <Card>
              <CardHeader title="How guests rated their last visit" description="Survey ratings, 5 is best" />
              <CardBody>
                {data.count === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-600">Ratings will show here after your first survey goes out.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {[5, 4, 3, 2, 1].map((rating) => {
                      const n = data.distribution.find((d) => d.rating === rating)?.n ?? 0;
                      const share = data.count ? (n / data.count) * 100 : 0;
                      return (
                        <li key={rating} className="flex items-center gap-3 text-sm">
                          <span className="flex w-10 shrink-0 items-center gap-1 font-medium text-slate-700">
                            {rating}
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
                          </span>
                          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                            <span className="block h-full rounded-full bg-amber-400" style={{ width: `${share}%` }} />
                          </span>
                          <span className="w-20 shrink-0 text-right text-slate-600">
                            {n} <span className="sr-only">{n === 1 ? "response" : "responses"} with {rating} stars,</span> ({Math.round(share)}%)
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="What guests said" description={data.count > data.responses.length ? `Latest ${data.responses.length} of ${data.count}` : "Newest first"} />
              {data.responses.length === 0 ? (
                <EmptyState
                  icon={<MessagesSquare className="h-6 w-6" aria-hidden />}
                  title="No feedback yet"
                  action={
                    <LinkButton href="/calendar" variant="secondary">
                      Find the survey draft in your calendar
                    </LinkButton>
                  }
                >
                  Send the two-question survey to your members and their answers will appear here. The steps are just below.
                </EmptyState>
              ) : (
                <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
                  {data.responses.map(({ response, firstName, lastName }) => (
                    <li key={response.id} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Stars rating={response.rating} />
                          <span className="text-sm font-medium text-slate-900">{firstName ? fullName({ firstName, lastName }) : "Former member"}</span>
                          {response.rating <= 3 && <Badge tone="amber">Worth a follow-up</Badge>}
                        </div>
                        <span className="text-xs text-slate-500">{shortDate(response.createdAt)}</span>
                      </div>
                      <p className={cn("mt-1.5 text-sm leading-6", response.comment ? "text-slate-700" : "italic text-slate-400")}>
                        {response.comment ?? "No comment left"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="How to ask" description="Ask, fix, then invite reviews" />
              <CardBody>
                <ol className="space-y-4 text-sm leading-6 text-slate-700">
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">1</span>
                    <div>
                      <p className="font-semibold text-slate-900">Send the two-question survey</p>
                      <p>
                        Add <code className="rounded bg-slate-100 px-1 py-0.5 text-xs font-semibold">{"{{survey_link}}"}</code> to any email or text. Guests rate their last visit
                        and tell you one thing to do better. A ready-made draft is in your{" "}
                        <Link href="/calendar" className={inlineLink}>
                          content calendar
                        </Link>{" "}
                        (month 2, week 4), or write your own in{" "}
                        <Link href="/campaigns" className={inlineLink}>
                          Campaigns
                        </Link>
                        .
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">2</span>
                    <div>
                      <p className="font-semibold text-slate-900">Fix what guests tell you</p>
                      <p>Read the comments here each week. Share them with your team and act on the ones that come up more than once.</p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">3</span>
                    <div>
                      <p className="font-semibold text-slate-900">Invite every member to leave an honest review</p>
                      <p>
                        Add <code className="rounded bg-slate-100 px-1 py-0.5 text-xs font-semibold">{"{{review_link}}"}</code> to a message that goes to all members. It opens
                        your Google review page.
                      </p>
                      {data.reviewUrl ? (
                        <p className="mt-1 flex items-center gap-1.5 font-medium text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" aria-hidden />
                          Your Google review link is set.
                        </p>
                      ) : (
                        <Notice tone="amber" className="mt-2">
                          Your Google review link is not set yet, so review invitations cannot be sent.{" "}
                          <Link href="/settings" className="font-semibold underline underline-offset-2">
                            Add it in Settings
                          </Link>
                        </Notice>
                      )}
                    </div>
                  </li>
                </ol>
              </CardBody>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader title="The rules for asking" description="Google's review policy" />
                <CardBody>
                  <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">
                    <li>
                      <span className="font-semibold text-slate-900">Invite everyone.</span> Do not ask only your happy guests.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Never pay for reviews.</span> No discounts, freebies or points in exchange for a review.
                    </li>
                    <li>
                      <span className="font-semibold text-slate-900">Never make a review the price of a reward.</span> Rewards are for visits, not for reviews.
                    </li>
                  </ul>
                  <p className="mt-3 text-sm leading-6 text-slate-700">
                    This app follows the same rules: after the survey, every guest sees your review link, whatever rating they gave.
                  </p>
                  <p className="mt-3 text-sm text-slate-500">
                    Source:{" "}
                    <a href={GOOGLE_POLICY_URL} target="_blank" rel="noreferrer" className={inlineLink}>
                      Google, Prohibited and restricted content (Maps user-generated content policy)
                    </a>
                    . General information, not legal advice.
                  </p>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title="Why reviews matter" description="From a 2026 survey of 1,002 U.S. consumers" />
                <CardBody>
                  <dl className="grid grid-cols-3 gap-3 text-center">
                    {[
                      { value: "97%", label: "read reviews for local businesses" },
                      { value: "74%", label: "look for reviews from the last three months" },
                      { value: "89%", label: "expect owners to respond to reviews" },
                    ].map((s) => (
                      <div key={s.value}>
                        <dt className="text-2xl font-bold text-slate-900">{s.value}</dt>
                        <dd className="mt-1 text-xs leading-5 text-slate-600">{s.label}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-4 text-sm text-slate-500">
                    Source:{" "}
                    <a href={BRIGHTLOCAL_URL} target="_blank" rel="noreferrer" className={inlineLink}>
                      BrightLocal, Local Consumer Review Survey 2026
                    </a>
                    . Industry research, not results from your restaurant.
                  </p>
                </CardBody>
              </Card>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
