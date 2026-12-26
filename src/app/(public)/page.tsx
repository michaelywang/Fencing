import Link from "next/link";
import { HubButton, SectionTitle, textLinkClass } from "@/components/hub/bits";
import { NextUp, relativeDay } from "@/components/hub/NextUp";
import { ResultChips } from "@/components/hub/ResultLines";
import { ScheduleRow, joinHolidays } from "@/components/hub/ScheduleRow";
import { RichText } from "@/components/RichText";
import { cx } from "@/components/ui";
import { addDays, formatDateLong, formatDateMedium, formatMonthDay, nowTimeInTimeZone, todayInTimeZone } from "@/lib/dates";
import { scheduleChanges } from "@/lib/hub/news";
import { CLASSROOM_KEY } from "@/lib/hub/pages";
import { POST_FROM_LABEL, RESPONSE_LABEL, isOnHome, needsResponse } from "@/lib/hub/posts";
import { toExercises } from "@/lib/exercises";
import { displayTitle } from "@/lib/practice";
import { asCard, fromPublic } from "@/lib/view";
import { getCurriculum } from "@/server/services/curriculum";
import { getPublicEvents, getPublicMeta, publicSnapshot } from "@/server/services/public";
import { getPublicPosts, getPublicResults, getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";

const MAX_NEWS = 5;

export default async function HomePage() {
  const now = new Date();
  const { meta, today, curriculum, events, posts, results, quickLinks, classroom, firstMeet } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const today = todayInTimeZone(meta.timezone, now);
    return {
      meta,
      today,
      curriculum: await getCurriculum(db),
      events: (await getPublicEvents(today, addDays(today, 365), db)).map((e) => ({ ...fromPublic(e), publishedAt: e.publishedAt })),
      posts: (await getPublicPosts(meta.timezone, {}, db)).filter((p) => isOnHome(p, today)),
      results: (await getPublicResults(db)).filter((r) => r.date <= today).slice(0, 3),
      quickLinks: (await getPublicSections("home", db)).filter((s) => s.links.length > 0),
      classroom: (await getPublicSections("resources", db)).find((s) => s.key === CLASSROOM_KEY && s.links.length > 0) ?? null,
      firstMeet: (await getPublicSections("learn", db)).find((s) => s.key === "first-meet") ?? null,
    };
  });

  const time = nowTimeInTimeZone(meta.timezone, now);
  const todays = events.filter((e) => e.date === today);
  // An event is still "next" until its end time; one without an end time stays up all day.
  const next = events.find((e) => e.status !== "canceled" && e.kind !== "holiday" && (e.date > today || !e.endTime || e.endTime > time)) ?? null;
  const canceledToday = todays.filter((e) => e.status === "canceled");
  const closedToday = todays.find((e) => e.kind === "holiday" && e.status !== "canceled");
  const alsoToday = todays.filter((e) => e.status !== "canceled" && e.kind !== "holiday" && e.id !== next?.id);

  const asks = posts.filter((p) => needsResponse(p, today)).sort((a, b) => a.response!.respondBy.localeCompare(b.response!.respondBy));
  const news = [
    ...posts
      .filter((p) => !needsResponse(p, today))
      .map((p) => ({ key: p.id, href: `/news/${p.id}`, title: p.title, detail: p.outcome ? "Outcome posted" : "", meta: `${POST_FROM_LABEL[p.from]} · ${formatMonthDay(todayInTimeZone(meta.timezone, new Date(p.publishedAt)))}`, at: p.publishedAt, change: false, updated: p.updatedAt })),
    ...scheduleChanges(events, today, now).map((c) => ({ key: `c-${c.id}`, href: `/e/${c.id}`, title: `${c.title}, ${formatDateMedium(c.date)}`, detail: c.text, meta: "Schedule change", at: c.at, change: true, updated: null })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, MAX_NEWS);
  const week = joinHolidays(events.filter((e) => e.date <= addDays(today, 6)).map((e) => asCard(e, curriculum)), (d) => addDays(d, 1));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold leading-tight text-gl-blue">{meta.teamName}</h1>
        <p className="text-base text-slate-700">{formatDateLong(today)}</p>
        {meta.publicIntro ? <RichText text={meta.publicIntro} className="mt-1 max-w-prose space-y-1 text-base text-slate-700" /> : null}
      </div>

      {canceledToday.map((e) => (
        <Link key={e.id} href={`/e/${e.id}`} className="block rounded-lg border-2 border-red-700 bg-red-50 px-4 py-3 text-base font-bold text-red-900 hover:underline" data-testid="canceled-today">
          Canceled today: {displayTitle(e)}
          {e.cancelReason ? <span className="font-semibold"> ({e.cancelReason})</span> : null}
        </Link>
      ))}
      {closedToday ? <p className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-800">Today: {displayTitle(closedToday)}</p> : null}

      {next ? <NextUp event={next} today={today} plan={toExercises(next.blocks, curriculum).filter((e) => e.name)} /> : null}
      {alsoToday.length ? (
        <ul className="space-y-2" aria-label="Also today">
          {alsoToday.map((e) => (
            <li key={e.id}>
              <ScheduleRow event={asCard(e, curriculum)} today={today} />
            </li>
          ))}
        </ul>
      ) : null}

      {asks.length ? (
        <section aria-labelledby="asks-heading" className="space-y-2" data-testid="needs-response">
          <SectionTitle id="asks-heading">Needs a response</SectionTitle>
          <ul className="divide-y divide-gl-red/20 rounded-lg border-2 border-gl-red bg-white">
            {asks.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <Link href={`/news/${p.id}`} className="text-base font-bold leading-snug text-slate-900 hover:underline">
                    {p.title}
                  </Link>
                  <p className="text-sm text-slate-700">
                    <strong className="text-gl-red-dark">By {relativeDay(p.response!.respondBy, today)}</strong> · {POST_FROM_LABEL[p.from]}
                  </p>
                </div>
                <HubButton href={p.response!.url} variant="accent">
                  {RESPONSE_LABEL[p.response!.kind]}
                </HubButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        {news.length ? (
          <section aria-labelledby="news-heading" className="space-y-2" data-testid="whats-new">
            <SectionTitle id="news-heading" action={<Link href="/news" className={textLinkClass}>All news</Link>}>
              What&apos;s new
            </SectionTitle>
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white shadow-sm">
              {news.map((n) => (
                <li key={n.key}>
                  <Link href={n.href} className="group block px-4 py-3 hover:bg-slate-50">
                    <span className="block text-base font-bold leading-snug text-slate-900 group-hover:underline">{n.title}</span>
                    {n.detail ? <span className="block text-base text-slate-800">{n.detail}</span> : null}
                    <span className={cx("block text-sm", n.change ? "font-semibold text-amber-900" : "text-slate-600")}>
                      {n.meta}
                      {n.updated ? ` · Updated ${formatMonthDay(todayInTimeZone(meta.timezone, new Date(n.updated)))}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {week.length ? (
          <section aria-labelledby="week-heading" className="space-y-2">
            <SectionTitle id="week-heading" action={<Link href="/schedule" className={textLinkClass}>Full schedule</Link>}>
              Next 7 days
            </SectionTitle>
            <ol className="space-y-2">
              {week.map(({ event, until }) => (
                <li key={event.id}>
                  <ScheduleRow event={event} today={today} until={until} />
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {results.length ? (
          <section aria-labelledby="results-heading" className="space-y-2" data-testid="latest-results">
            <SectionTitle id="results-heading" action={<Link href="/results" className={textLinkClass}>All results</Link>}>
              Latest results
            </SectionTitle>
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white shadow-sm">
              {results.map((r) => (
                <li key={r.id}>
                  <Link href={`/e/${r.id}`} className="block space-y-1.5 px-4 py-3 hover:bg-slate-50">
                    <span className="block text-base font-bold leading-snug text-slate-900">{r.title}</span>
                    <span className="block text-sm text-slate-600">{formatDateMedium(r.date)}</span>
                    <ResultChips results={r.results} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="space-y-6">
          {firstMeet ? (
            <section aria-labelledby="new-heading" className="space-y-2 rounded-lg border-l-[6px] border-gl-red bg-gl-blue-soft p-4">
              <SectionTitle id="new-heading">New to fencing?</SectionTitle>
              <p className="text-base text-slate-800">What you will see, how the score works and when to cheer.</p>
              <HubButton href="/learn/first-meet" variant="primary">
                {firstMeet.title}
              </HubButton>
            </section>
          ) : null}
          {classroom || quickLinks.length ? (
            <section aria-labelledby="links-heading" className="space-y-2">
              <SectionTitle id="links-heading">Quick links</SectionTitle>
              <ul className="grid grid-cols-2 gap-2">
                {classroom ? (
                  <li className="col-span-2 flex">
                    <HubButton href={classroom.links[0].url} variant="primary" className="w-full">
                      {classroom.title}
                    </HubButton>
                  </li>
                ) : null}
                {quickLinks.map((s) => (
                  <li key={s.key} className="flex">
                    <HubButton href={s.links[0].url} className="w-full">
                      {s.title}
                    </HubButton>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
