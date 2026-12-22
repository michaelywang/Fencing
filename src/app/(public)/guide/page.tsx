import { EmptyLine, PageTitle } from "@/components/hub/bits";
import { SectionCard, SectionJumps } from "@/components/hub/SectionCard";
import { getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team Guide" };

export default async function GuidePage() {
  const sections = await getPublicSections("guide");
  return (
    <div className="space-y-5">
      <PageTitle title="Team Guide">How the team runs, in one place.</PageTitle>
      <SectionJumps sections={sections} />
      {sections.length ? (
        <div className="gap-4 md:columns-2 [&>section]:mb-4 [&>section]:break-inside-avoid">
          {sections.map((s) => (
            <SectionCard key={s.key} section={s} />
          ))}
        </div>
      ) : (
        <EmptyLine>The coaches are still writing this page. Check back soon.</EmptyLine>
      )}
    </div>
  );
}
