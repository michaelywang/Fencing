import { EmptyLine, HubButton, LinkButtons, PageTitle } from "@/components/hub/bits";
import { HubProse } from "@/components/hub/HubProse";
import { SectionCard } from "@/components/hub/SectionCard";
import { VideoCard } from "@/components/hub/VideoCard";
import { CLASSROOM_KEY, type PublicSection } from "@/lib/hub/pages";
import { getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resources" };

/** Google Classroom, videos and groups of links, in the order the coaches put them. */
export default async function ResourcesPage() {
  const sections = await getPublicSections("resources");
  return (
    <div className="space-y-5">
      <PageTitle title="Resources">Google Classroom, videos and useful links.</PageTitle>
      {sections.length ? (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          {sections.map((s) => (s.key === CLASSROOM_KEY && s.links.length ? <Classroom key={s.key} section={s} /> : s.videos.length ? <Videos key={s.key} section={s} /> : <SectionCard key={s.key} section={s} />))}
        </div>
      ) : (
        <EmptyLine>Useful links will be posted here.</EmptyLine>
      )}
    </div>
  );
}

function Classroom({ section: s }: { section: PublicSection }) {
  return (
    <section id={s.key} aria-labelledby={`${s.key}-title`} className="on-dark flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border-t-[6px] border-gl-red bg-gl-blue px-4 py-5 text-white shadow-md sm:px-6 md:col-span-2">
      <div className="min-w-0">
        <h2 id={`${s.key}-title`} className="font-display text-3xl font-bold leading-none">
          {s.title}
        </h2>
        {s.body.trim() ? <p className="mt-1.5 max-w-prose whitespace-pre-line text-base text-blue-50">{s.body}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {s.links.map((l, i) => (
          <HubButton key={i} href={l.url} variant="onDark" className="text-base">
            {l.label}
          </HubButton>
        ))}
      </div>
    </section>
  );
}

/** Videos get the full width, two in a row on phones. The one that is playing takes a row to itself. */
function Videos({ section: s }: { section: PublicSection }) {
  return (
    <section id={s.key} aria-labelledby={`${s.key}-title`} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5 md:col-span-2">
      <h2 id={`${s.key}-title`} className="font-display text-2xl font-bold leading-tight text-gl-blue">
        {s.title}
      </h2>
      <HubProse text={s.body} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {s.videos.map((v, i) => (
          <VideoCard key={`${v.id}-${i}`} id={v.id} title={v.title} />
        ))}
      </div>
      <LinkButtons links={s.links} />
    </section>
  );
}
