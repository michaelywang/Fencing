import { BodyMap } from "@/components/care/BodyMap";
import { CareHeader } from "@/components/care/CareHeader";
import { CareArea, CareText } from "@/components/care/CareSection";
import { EmptyLine, HubButton } from "@/components/hub/bits";
import { INJURY_THEME } from "@/lib/exercises";
import { findTheme } from "@/lib/curriculum";
import { CARE_HREF, GET_HELP_KEY } from "@/lib/hub/pages";
import { getCurriculum } from "@/server/services/curriculum";
import { publicSnapshot } from "@/server/services/public";
import { getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Injury Care" };

export default async function PreventPage() {
  const { sections, curriculum } = await publicSnapshot(async (db) => ({ sections: await getPublicSections("prevent", db), curriculum: await getCurriculum(db) }));
  // The same color these exercises have in a practice.
  const color = findTheme(curriculum, INJURY_THEME.key)?.theme.color ?? INJURY_THEME.color;
  const areas = sections.filter((s) => s.exercises.length);
  return (
    <div className="space-y-5">
      <CareHeader tab="prevent" />
      <p className="no-print flex flex-wrap items-center gap-x-4 gap-y-2 text-base text-slate-800">
        Hurt right now?
        <HubButton href={`${CARE_HREF.recover}#${GET_HELP_KEY}`} variant="accent">
          Get help first
        </HubButton>
      </p>
      {sections.length ? (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start print:grid-cols-2 print:items-start">
          <BodyMap title="Pick a spot" sections={areas} color={color} />
          {sections.map((s) => (s.exercises.length ? <CareArea key={s.key} section={s} color={color} /> : <CareText key={s.key} section={s} />))}
        </div>
      ) : (
        <EmptyLine>Prevention exercises will be posted here.</EmptyLine>
      )}
    </div>
  );
}
