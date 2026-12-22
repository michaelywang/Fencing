import Link from "next/link";
import { EmptyLine, FilterPills, LinkTabs, PageTitle } from "@/components/hub/bits";
import { TeamResultPanel } from "@/components/hub/ResultLines";
import { SectionCard } from "@/components/hub/SectionCard";
import { formatDateMedium } from "@/lib/dates";
import { TEAMS, TEAM_LABEL, recordText, seasonRecord } from "@/lib/hub/results";
import { homeAwayLabel } from "@/lib/practice";
import { publicSnapshot } from "@/server/services/public";
import { getPublicResults, getPublicSections, getSeasonNames } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[]; season?: string | string[] }> }) {
  const { tab, season } = await searchParams;
  const resources = tab === "resources";
  const tabs = (
    <LinkTabs
      label="Results and resources"
      tabs={[
        { href: "/results", label: "Results", active: !resources },
        { href: "/results?tab=resources", label: "Resources", active: resources },
      ]}
    />
  );

  if (resources) {
    const sections = await getPublicSections("resources");
    return (
      <div className="space-y-5">
        <PageTitle title="Resources" />
        {tabs}
        {sections.length ? (
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            {sections.map((s) => (
              <SectionCard key={s.key} section={s} />
            ))}
          </div>
        ) : (
          <EmptyLine>Useful links will be posted here.</EmptyLine>
        )}
      </div>
    );
  }

  const { all, names } = await publicSnapshot(async (db) => {
    const all = await getPublicResults(db);
    return { all, names: await getSeasonNames([...new Set(all.map((r) => r.seasonId))], db) };
  });
  // Results arrive newest first, so the first season is the latest one.
  const seasons = [...new Set(all.map((r) => r.seasonId))];
  const shown = seasons.find((s) => s === season) ?? seasons[0];
  const list = all.filter((r) => r.seasonId === shown);
  const flat = list.flatMap((r) => r.results);
  return (
    <div className="space-y-5">
      <PageTitle eyebrow={shown ? names.get(shown) : undefined} title="Results" />
      {tabs}
      {seasons.length > 1 ? <FilterPills label="Season" options={seasons.map((s) => ({ label: names.get(s) ?? "Season", href: `/results?season=${s}`, active: s === shown }))} /> : null}
      {list.length === 0 ? <EmptyLine>Scores will be posted here after the first meet.</EmptyLine> : null}
      {flat.some((r) => r.glScore !== null) ? (
        <section aria-label="Season record" className="grid grid-cols-2 gap-3 sm:max-w-lg" data-testid="season-record">
          {TEAMS.filter((t) => flat.some((r) => r.team === t && r.glScore !== null)).map((t) => {
            const rec = seasonRecord(flat, t);
            return (
              <div key={t} className="rounded-xl border-t-[6px] border-gl-red bg-gl-blue px-4 py-4 text-white shadow-md">
                <h2 className="font-display text-xl font-bold leading-none">{TEAM_LABEL[t]}</h2>
                <p className="mt-1 font-display text-5xl font-bold leading-none tabular-nums">
                  <span aria-hidden>{recordText(rec)}</span>
                  <span className="sr-only">
                    {rec.wins} wins, {rec.losses} losses{rec.ties ? `, ${rec.ties} ties` : ""}
                  </span>
                </p>
                <p className="mt-1 text-sm text-blue-50">Won–lost{rec.ties ? "–tied" : ""} in dual meets</p>
              </div>
            );
          })}
        </section>
      ) : null}
      <ol className="space-y-4">
        {list.map((r) => (
          <li key={r.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="result">
            <div>
              <h3 className="font-display text-2xl font-bold leading-tight text-slate-900">
                <Link href={`/e/${r.id}`} className="hover:underline">
                  {r.kind === "meet" && r.opponent ? r.opponent : r.title}
                </Link>
              </h3>
              <p className="text-sm text-slate-600">
                {formatDateMedium(r.date)}
                {r.homeAway ? ` · ${homeAwayLabel(r.homeAway)}` : ""}
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {r.results.map((t) => (
                <TeamResultPanel key={t.team} result={t} opponent={r.opponent} />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
