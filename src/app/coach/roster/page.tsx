import { NoWorkspace } from "@/components/coach/NoWorkspace";
import { RosterPage } from "@/components/coach/RosterPage";
import { todayInTimeZone } from "@/lib/dates";
import { requireCoachPage } from "@/server/http";
import { getRoster } from "@/server/services/roster";
import { listWorkspaces, pickDefaultSeason } from "@/server/services/scope";
import { getSettings } from "@/server/services/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Roster" };

export default async function Page({ searchParams }: { searchParams: Promise<{ season?: string | string[] }> }) {
  await requireCoachPage();
  const { season } = await searchParams;
  const [seasons, { timezone }] = await Promise.all([listWorkspaces(), getSettings()]);
  const chosen = seasons.find((s) => s.id === season) ?? pickDefaultSeason(seasons, todayInTimeZone(timezone)) ?? seasons[0];
  if (!chosen) return <NoWorkspace />;
  return <RosterPage key={chosen.id} seasons={seasons.map((s) => ({ id: s.id, name: s.name }))} seasonId={chosen.id} roster={await getRoster(chosen.id)} />;
}
