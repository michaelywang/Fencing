import Link from "next/link";
import { CanceledBadge, PublicationBadge } from "@/components/badges";
import { ThemeBar } from "@/components/plan/ThemeBar";
import { DayPlan } from "@/components/plan/PlanGlance";
import { FilterPills, SectionTitle } from "@/components/hub/bits";
import { Notice, buttonClass } from "@/components/ui";
import { formatClock, formatDateMedium, formatMonthYear, monthOf, todayInTimeZone } from "@/lib/dates";
import { countExercises, countSets, themeMix, toExercises, totalSets } from "@/lib/exercises";
import { displayTitle } from "@/lib/practice";
import { logEvents } from "@/lib/practiceLog";
import { pageTrack } from "@/server/pageTrack";
import { getCurriculum } from "@/server/services/curriculum";
import { listTrackEvents } from "@/server/services/events";
import { getSettings } from "@/server/services/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Practice log" };

/** Everything the team did and has planned, drafts and coach notes included, to read back or download. */
export default async function PracticeLogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ws = await pageTrack("/coach/log", sp);
  if (!ws) return <Notice tone="info">Add a season first, under Season.</Notice>;
  const held = sp.when !== "all";
  const [curriculum, settings, all] = await Promise.all([getCurriculum(), getSettings(), listTrackEvents(ws.track.id)]);
  const today = todayInTimeZone(settings.timezone);
  const list = logEvents(all).filter((e) => !held || e.date <= today).reverse();
  const months = new Map<string, typeof list>();
  for (const e of list) {
    const { year, month } = monthOf(e.date);
    const name = formatMonthYear(year, month);
    months.set(name, [...(months.get(name) ?? []), e]);
  }
  const href = (when: string) => `/coach/log?track=${ws.track.id}${when ? `&when=${when}` : ""}`;
  const every = list.flatMap((e) => toExercises(e.blocks, curriculum).filter((x) => x.name));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto max-w-2xl">
          <h1 className="text-xl font-bold text-slate-900">Practice log</h1>
          <p className="mt-1 text-sm text-slate-700">
            Every practice in {ws.track.name}, newest first, with drafts and your private notes. The spreadsheet has one row per exercise and opens in Excel, Numbers and Google Sheets. Practices from the older, longer format keep all their text there.
          </p>
        </div>
        <a href={`/api/practice-log?track=${ws.track.id}${held ? "&when=held" : ""}`} download className={buttonClass("primary")}>
          Download spreadsheet
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterPills
          label="Which practices"
          options={[
            { label: "Up to today", href: href(""), active: held },
            { label: "Whole plan", href: href("all"), active: !held },
          ]}
        />
        <p className="text-sm tabular-nums text-slate-700">
          {list.length} {list.length === 1 ? "practice" : "practices"} · {countExercises(every.length)} · {countSets(totalSets(every))}
        </p>
      </div>

      {list.length === 0 ? <Notice tone="info">{held ? "No practices up to today in this track yet." : "This track has no practices yet."}</Notice> : null}
      {[...months].map(([name, events]) => (
        <section key={name} className="space-y-2" aria-label={name}>
          <SectionTitle>{name}</SectionTitle>
          <ol className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {events.map((e) => {
              const exercises = toExercises(e.blocks, curriculum).filter((x) => x.name);
              return (
                <li key={e.id} className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3" data-testid="log-entry">
                  <div className="space-y-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-slate-700">
                      <span className="font-semibold">
                        {formatDateMedium(e.date)}
                        {e.startTime ? `, ${formatClock(e.startTime)}` : ""}
                      </span>
                      {e.status === "canceled" ? <CanceledBadge /> : e.publication === "published" ? null : <PublicationBadge state={e.publication} />}
                    </p>
                    <h3 className="text-base font-bold leading-snug text-slate-900">
                      <Link href={`/coach/e/${e.id}?track=${ws.track.id}`} className="hover:underline">
                        {displayTitle(e)}
                      </Link>
                    </h3>
                  </div>
                  {exercises.length ? (
                    <>
                      <ThemeBar mix={themeMix(exercises)} />
                      <DayPlan list={exercises} />
                    </>
                  ) : (
                    <p className="text-sm text-slate-600">No exercises.</p>
                  )}
                  {e.completedNotes ? <p className="whitespace-pre-wrap border-t border-slate-200 pt-2 text-sm text-slate-700">🔒 {e.completedNotes}</p> : null}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
