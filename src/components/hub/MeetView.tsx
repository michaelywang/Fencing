import Link from "next/link";
import type { ReactNode } from "react";
import { CanceledBadge, DemoBadge, EventTypeBadge, TentativeBadge } from "@/components/badges";
import { ExternalLink, RichText } from "@/components/RichText";
import { cx } from "@/components/ui";
import { formatDateLong, formatTimestamp } from "@/lib/dates";
import type { PublicPost } from "@/lib/hub/posts";
import type { PublicSection } from "@/lib/hub/pages";
import type { TeamResult } from "@/lib/hub/results";
import { mapUrl, meetTimes, placeOf, teamsLabel } from "@/lib/meets";
import { displayTitle, homeAwayLabel } from "@/lib/practice";
import type { ViewEvent } from "@/lib/view";
import { LinkButtons, SectionTitle, textLinkClass } from "./bits";
import { HubProse } from "./HubProse";
import { MeetTimes } from "./MeetTimes";
import { PostView } from "./PostView";
import { PrintButton } from "./PrintButton";
import { TeamResultPanel } from "./ResultLines";

interface Props {
  event: ViewEvent;
  today: string;
  timezone: string;
  posts?: PublicPost[];
  results?: TeamResult[];
  /** The team's meet-day checklist, used when this meet has no list of its own. */
  checklist?: PublicSection | null;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

/** A meet or tournament the way families see it, plus a one-page print version. */
export function MeetView({ event, today, timezone, posts = [], results = [], checklist }: Props) {
  const canceled = event.status === "canceled";
  const place = placeOf(event);
  const map = mapUrl(place);
  const upcoming = event.date >= today;
  const details = event.meet?.details.trim() ?? "";
  const showDetails = details && !event.announcement.includes(details);
  return (
    <>
      <article className="space-y-4 print:hidden">
        <header className="on-dark hub-stripe space-y-4 rounded-xl border-t-[6px] border-gl-red bg-gl-blue p-4 text-white shadow-md sm:p-6">
          <div>
            <div className="flex flex-wrap gap-1.5">
              <EventTypeBadge kind={event.kind} />
              {event.meet?.homeAway ? <span className="rounded bg-white px-1.5 py-0.5 text-xs font-bold text-gl-blue">{homeAwayLabel(event.meet.homeAway)}</span> : null}
              {canceled ? <CanceledBadge /> : null}
              {event.confirmation === "tentative" ? <TentativeBadge /> : null}
              {event.isDemo ? <DemoBadge /> : null}
            </div>
            <h1 className={cx("mt-2 font-display text-4xl font-bold leading-none tracking-tight sm:text-6xl", canceled && "line-through decoration-4")}>{displayTitle(event)}</h1>
            <p className="mt-2 text-lg font-semibold">{formatDateLong(event.date)}</p>
          </div>
          {canceled ? (
            <p role="alert" className="rounded-md bg-white px-3 py-2 text-base font-bold text-red-900">
              This meet is canceled{event.cancelReason ? `: ${event.cancelReason}` : "."}
            </p>
          ) : (
            <MeetTimes event={event} showReminder={upcoming} />
          )}
        </header>

        {event.notice && !canceled ? (
          <p role="status" className="rounded-md border-2 border-amber-500 bg-amber-50 px-3 py-2 text-base font-semibold text-amber-950" data-testid="change-notice">
            {event.notice.text} <span className="font-normal">(updated {formatTimestamp(event.notice.at, timezone)})</span>
          </p>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <Block title="Where">
            {place.name || place.address ? (
              <>
                {place.name ? <p className="text-base font-bold text-slate-900">{place.name}</p> : null}
                {place.address ? <p className="text-base text-slate-800">{place.address}</p> : null}
                {map ? (
                  <ExternalLink href={map} className={cx(textLinkClass, "inline-flex min-h-11 items-center text-base")}>
                    Open in Maps ↗
                  </ExternalLink>
                ) : null}
              </>
            ) : (
              <p className="text-base text-slate-800">The place isn&apos;t posted yet.</p>
            )}
            {event.meet ? (
              <p className="text-base text-slate-800">
                <strong>Teams fencing:</strong> {teamsLabel(event.meet.teams)}
              </p>
            ) : null}
          </Block>
          <Bring event={event} checklist={checklist} />
        </div>

        {event.announcement || showDetails ? (
          <Block title="From the coaches">
            {event.announcement ? <RichText text={event.announcement} className="max-w-prose space-y-2 text-base leading-relaxed text-slate-800" /> : null}
            {showDetails ? (
              <details>
                <summary className={cx(textLinkClass, "inline-flex min-h-11 items-center")}>More details</summary>
                <RichText text={details} className="max-w-prose space-y-2 text-base leading-relaxed text-slate-800" />
              </details>
            ) : null}
          </Block>
        ) : null}

        {posts.length ? (
          <section className="space-y-3" aria-label="Posts about this meet">
            {posts.map((p) => (
              <PostView key={p.id} post={p} timezone={timezone} today={today} linkTitle hideEvent />
            ))}
          </section>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <LinkButtons links={event.links.map((l) => ({ label: l.label || l.url.replace(/^https?:\/\//, ""), url: l.url }))} />
          <PrintButton>Print meet sheet</PrintButton>
        </div>

        {results.length ? (
          <Block title="Result">
            <div className="grid gap-3 md:grid-cols-2">
              {results.map((r) => (
                <TeamResultPanel key={r.team} result={r} opponent={event.meet?.opponent ?? ""} />
              ))}
            </div>
          </Block>
        ) : null}
      </article>
      <MeetSheet event={event} checklist={checklist} />
    </>
  );
}

function Bring({ event, checklist }: Pick<Props, "event" | "checklist">) {
  if (event.equipment.length) {
    return (
      <Block title="What to bring">
        <ul className="ml-5 list-disc text-base text-slate-800">
          {event.equipment.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </Block>
    );
  }
  if (!checklist?.body.trim()) return null;
  return (
    <Block title="What to bring">
      <details>
        <summary className={cx(textLinkClass, "inline-flex min-h-11 items-center text-base")}>{checklist.title}</summary>
        <HubProse text={checklist.body} />
      </details>
      <p className="text-sm text-slate-600">
        Also in the <Link href={`/guide#${checklist.key}`} className={textLinkClass}>Team Guide</Link>.
      </p>
    </Block>
  );
}

/** One clean printed page: times, address, teams and what to bring. Only visible on paper. */
function MeetSheet({ event, checklist }: Pick<Props, "event" | "checklist">) {
  const place = placeOf(event);
  return (
    <div className="hidden text-black print:block" data-testid="meet-sheet">
      <h1 className="text-3xl font-bold">{displayTitle(event)}</h1>
      <p className="text-xl">{formatDateLong(event.date)}</p>
      {event.status === "canceled" ? <p className="text-xl font-bold">CANCELED</p> : null}
      <table className="mt-4 w-full border-collapse text-xl">
        <tbody>
          {meetTimes(event).map((t) => (
            <tr key={t.key} className="border-b border-slate-400">
              <th scope="row" className="py-2 text-left font-semibold">
                {t.label}
              </th>
              <td className="py-2 text-right font-bold">{t.value ?? "Not posted yet"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 space-y-1 text-lg">
        {place.name || place.address ? (
          <p>
            <strong>Where:</strong> {[place.name, place.address].filter(Boolean).join(", ")}
          </p>
        ) : null}
        {event.meet ? (
          <p>
            <strong>Teams:</strong> {teamsLabel(event.meet.teams)}
          </p>
        ) : null}
      </div>
      {event.equipment.length || checklist?.body.trim() ? (
        <div className="mt-4 text-base [&_ul]:columns-2">
          <p className="text-lg font-bold">What to bring</p>
          {event.equipment.length ? (
            <ul className="ml-5 list-disc">
              {event.equipment.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          ) : (
            <RichText text={checklist!.body} className="text-base" />
          )}
        </div>
      ) : null}
    </div>
  );
}
