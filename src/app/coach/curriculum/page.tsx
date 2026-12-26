import { ThemesPage, type ThemeCounts } from "@/components/coach/ThemesPage";
import { pageTrack } from "@/server/pageTrack";
import { listEvents } from "@/server/services/events";
import { getCurriculum } from "@/server/services/curriculum";
import { listSeasons } from "@/server/services/library";
import { rollUp } from "@/lib/exercises";
import { addDays, diffDays } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Themes" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ws = await pageTrack("/coach/curriculum", await searchParams);
  const season = ws ? (await listSeasons()).find((s) => s.id === ws.season.id) : null;
  const counts: ThemeCounts = {};
  if (ws && season) {
    const end = diffDays(season.startDate, season.endDate) > 390 ? addDays(season.startDate, 390) : season.endDate;
    const roll = rollUp(await listEvents({ trackId: ws.track.id, from: season.startDate, to: end }), await getCurriculum());
    for (const t of roll.themes) {
      if (t.theme.id) counts[t.theme.id] = t.count;
      for (const c of t.categories) if (c.category) counts[c.category.id] = c.count;
    }
  }
  return <ThemesPage counts={counts} trackName={ws?.track.name ?? null} />;
}
