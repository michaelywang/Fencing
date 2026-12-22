import { EmptyLine, PageTitle, SectionTitle } from "@/components/hub/bits";
import { PostView } from "@/components/hub/PostView";
import { ScheduleRow } from "@/components/hub/ScheduleRow";
import { SectionCard } from "@/components/hub/SectionCard";
import { addDays, todayInTimeZone } from "@/lib/dates";
import { isOnHome } from "@/lib/hub/posts";
import { fromPublic } from "@/lib/view";
import { getPublicEvents, getPublicMeta, publicSnapshot } from "@/server/services/public";
import { getPublicPosts, getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team Life" };

export default async function LifePage() {
  const { meta, today, events, posts, sections } = await publicSnapshot(async (db) => {
    const meta = await getPublicMeta(db);
    const today = todayInTimeZone(meta.timezone);
    return {
      meta,
      today,
      events: (await getPublicEvents(today, addDays(today, 365), db)).filter((e) => e.kind === "other").map(fromPublic),
      posts: await getPublicPosts(meta.timezone, { section: "life" }, db),
      sections: await getPublicSections("life", db),
    };
  });
  // Posts stay in their section after they leave Home: current ones are open, earlier ones fold away.
  const current = posts.filter((p) => isOnHome(p, today));
  const earlier = posts.filter((p) => !isOnHome(p, today));
  return (
    <div className="space-y-6">
      <PageTitle title="Team Life">Events, traditions and ways to help.</PageTitle>
      {events.length ? (
        <section aria-labelledby="events-heading" className="space-y-2">
          <SectionTitle id="events-heading">Coming up</SectionTitle>
          <ol className="grid gap-2 md:grid-cols-2">
            {events.map((e) => (
              <li key={e.id}>
                <ScheduleRow event={e} today={today} />
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {current.length ? (
        <section aria-labelledby="posts-heading" className="space-y-3">
          <SectionTitle id="posts-heading">Latest</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            {current.map((p) => (
              <PostView key={p.id} post={p} timezone={meta.timezone} today={today} headingLevel={3} linkTitle />
            ))}
          </div>
        </section>
      ) : null}
      {sections.length ? (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          {sections.map((s) => (
            <SectionCard key={s.key} section={s} />
          ))}
        </div>
      ) : null}
      {earlier.length ? (
        <details className="rounded-lg border border-slate-200 bg-white p-4">
          <summary className="inline-flex min-h-11 items-center font-semibold text-gl-blue underline">Earlier posts ({earlier.length})</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2 md:items-start">
            {earlier.map((p) => (
              <PostView key={p.id} post={p} timezone={meta.timezone} today={today} headingLevel={3} linkTitle />
            ))}
          </div>
        </details>
      ) : null}
      {!events.length && !posts.length && !sections.length ? <EmptyLine>Team events will be posted here.</EmptyLine> : null}
    </div>
  );
}
