import Link from "next/link";
import { RichText } from "@/components/RichText";
import { cx } from "@/components/ui";
import { formatDateMedium, formatMonthDay, todayInTimeZone } from "@/lib/dates";
import { POST_FROM_LABEL, POST_SECTION_LABEL, RESPONSE_LABEL, isResponseOpen, type PublicPost } from "@/lib/hub/posts";
import { HubButton, LinkButtons, textLinkClass } from "./bits";

export function PostMeta({ post, timezone }: { post: PublicPost; timezone: string }) {
  const day = (at: string) => formatMonthDay(todayInTimeZone(timezone, new Date(at)));
  return (
    <p className="text-sm text-slate-600">
      <span className="font-semibold text-slate-800">{POST_FROM_LABEL[post.from]}</span> · {day(post.publishedAt)}
      {post.updatedAt ? <span className="font-semibold text-slate-800"> · Updated {day(post.updatedAt)}</span> : null}
      {post.section === "life" ? <> · {POST_SECTION_LABEL.life}</> : null}
    </p>
  );
}

/** The whole post: message, response button or outcome, links and linked event. */
export function PostView({ post, timezone, today, headingLevel = 2, linkTitle, hideEvent }: { post: PublicPost; timezone: string; today: string; headingLevel?: 1 | 2 | 3; linkTitle?: boolean; hideEvent?: boolean }) {
  const H = `h${headingLevel}` as "h1" | "h2" | "h3";
  const open = isResponseOpen(post, today);
  return (
    <article className="space-y-3 rounded-lg border border-slate-200 border-l-4 border-l-gl-blue bg-white p-4 shadow-sm sm:p-5" data-testid="post">
      <header className="space-y-1">
        <H className={cx("font-display font-bold leading-tight text-slate-900", headingLevel === 1 ? "text-3xl sm:text-4xl" : "text-2xl")}>
          {linkTitle ? (
            <Link href={`/news/${post.id}`} className="hover:underline">
              {post.title}
            </Link>
          ) : (
            post.title
          )}
        </H>
        <PostMeta post={post} timezone={timezone} />
      </header>
      {post.outcome ? (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2">
          <p className="text-sm font-bold text-emerald-900">Outcome</p>
          <RichText text={post.outcome} className="space-y-1 text-base text-emerald-950" />
        </div>
      ) : null}
      <RichText text={post.message} className="max-w-prose space-y-3 text-base leading-relaxed text-slate-800" />
      {post.response && !post.outcome ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-gl-red-soft px-3 py-2.5">
          {open ? (
            <>
              <HubButton href={post.response.url} variant="accent">
                {RESPONSE_LABEL[post.response.kind]}
              </HubButton>
              <span className="text-sm font-semibold text-gl-red-dark">Respond by {formatDateMedium(post.response.respondBy)}</span>
            </>
          ) : (
            <span className="text-sm font-semibold text-gl-red-dark">Responses closed {formatDateMedium(post.response.respondBy)}</span>
          )}
        </div>
      ) : null}
      <LinkButtons links={post.links} />
      {post.event && !hideEvent ? (
        <p className="text-sm">
          About:{" "}
          <Link href={`/e/${post.event.id}`} className={textLinkClass}>
            {post.event.title}, {formatDateMedium(post.event.date)}
          </Link>
        </p>
      ) : null}
    </article>
  );
}
