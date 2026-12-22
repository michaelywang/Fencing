import Link from "next/link";
import { EmptyLine, FilterPills, PageTitle, textLinkClass } from "@/components/hub/bits";
import { RosterView } from "@/components/hub/RosterView";
import { Notice } from "@/components/ui";
import { todayInTimeZone } from "@/lib/dates";
import { getCurrentSession } from "@/server/http";
import { getPublicMeta } from "@/server/services/public";
import { getPublicRoster, getPublishedRosterSeasons } from "@/server/services/publicHub";
import { getRoster } from "@/server/services/roster";
import { listWorkspaces, pickDefaultSeason } from "@/server/services/scope";

export const dynamic = "force-dynamic";
export const metadata = { title: "Roster" };

export default async function RosterPage({ searchParams }: { searchParams: Promise<{ season?: string | string[] }> }) {
  const { season } = await searchParams;
  const { timezone } = await getPublicMeta();
  const today = todayInTimeZone(timezone);
  const published = await getPublishedRosterSeasons();
  // A signed-in coach sees the current season's roster before it is published. Nobody else does.
  const session = await getCurrentSession();
  const current = session ? pickDefaultSeason(await listWorkspaces(), today) : null;
  const draft = current && !season && !published.some((s) => s.id === current.id) ? await getRoster(current.id) : null;
  if (current && draft?.fencers.length) {
    return (
      <div className="space-y-5">
        <PageTitle eyebrow={current.name} title="Roster" />
        <Notice tone="warn">
          <strong>Preview for coaches.</strong> This roster isn&apos;t published, so families see only that it isn&apos;t posted yet.{" "}
          <Link href="/coach/roster" className="font-semibold underline">
            Edit or publish the roster
          </Link>
        </Notice>
        <RosterView fencers={draft.fencers} />
      </div>
    );
  }
  const shown = published.find((s) => s.id === season) ?? published.find((s) => s.startDate <= today) ?? published[0];
  if (!shown) {
    return (
      <div className="space-y-5">
        <PageTitle title="Roster" />
        <EmptyLine>
          The roster isn&apos;t posted yet.
          {session ? (
            <>
              {" "}
              <Link href="/coach/roster" className={textLinkClass}>
                Add fencers
              </Link>
            </>
          ) : null}
        </EmptyLine>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <PageTitle eyebrow={shown.name} title="Roster" />
      {published.length > 1 ? <FilterPills label="Season" options={published.map((s) => ({ label: s.name, href: `/roster?season=${s.id}`, active: s.id === shown.id }))} /> : null}
      <RosterView fencers={await getPublicRoster(shown.id)} />
    </div>
  );
}
