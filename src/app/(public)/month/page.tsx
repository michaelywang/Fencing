import Link from "next/link";
import { ScheduleTabs } from "@/components/hub/ScheduleTabs";
import { PublicMonth } from "@/components/public/PublicMonth";
import { SectionTitle } from "@/components/hub/bits";
import { ThemeRollUp } from "@/components/plan/ThemeRollUp";
import { getCurriculum } from "@/server/services/curriculum";
import { rollUp } from "@/lib/exercises";
import { buttonClass } from "@/components/ui";
import { getPhasesInRange, getPublicEvents, getPublicMeta, publicSnapshot } from "@/server/services/public";
import { addMonths, formatMonthYear, monthGrid, monthKey, monthOf, parseMonthKey, todayInTimeZone } from "@/lib/dates";
import { asCard, fromPublic } from "@/lib/view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Month" };

export default async function PublicMonthPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  // one consistent read of the live schedule (never half before / half after a replacement)
  const { meta, year, month, events, phases } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const { year, month } = parseMonthKey(m) ?? monthOf(todayInTimeZone(meta.timezone));
    const grid = monthGrid(year, month);
    const from = grid[0][0];
    const to = grid[grid.length - 1][6];
    return { meta, year, month, events: (await getPublicEvents(from, to, db)).map(fromPublic), phases: await getPhasesInRange(from, to, db) };
  });
  const today = todayInTimeZone(meta.timezone);
  const curriculum = await getCurriculum();
  const roll = rollUp(events.filter((e) => e.date.startsWith(monthKey(year, month))), curriculum);
  const prev = addMonths(year, month, -1);
  const next = addMonths(year, month, 1);

  return (
    <div className="space-y-3">
      <ScheduleTabs active="month" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold leading-none text-gl-blue">{formatMonthYear(year, month)}</h1>
        <nav className="flex gap-2" aria-label="Change month">
          <Link className={buttonClass("secondary", "sm")} href={`/month?m=${monthKey(prev.year, prev.month)}`}>
            ‹ Previous
          </Link>
          <Link className={buttonClass("secondary", "sm")} href="/month">
            Today
          </Link>
          <Link className={buttonClass("secondary", "sm")} href={`/month?m=${monthKey(next.year, next.month)}`}>
            Next ›
          </Link>
        </nav>
      </div>
      <PublicMonth year={year} month={month} today={today} events={events.map((e) => asCard(e, curriculum))} phases={phases} />
      {roll.count ? (
        <section aria-labelledby="month-themes" className="space-y-2 pt-3">
          <SectionTitle id="month-themes">{`${formatMonthYear(year, month)} by theme`}</SectionTitle>
          <ThemeRollUp roll={roll} eventHref={(id) => `/e/${id}`} />
        </section>
      ) : null}
    </div>
  );
}
