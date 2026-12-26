import { BodyMap } from "@/components/care/BodyMap";
import { CareHeader } from "@/components/care/CareHeader";
import { CarePlan } from "@/components/care/CarePlan";
import { CareExercises, CareText } from "@/components/care/CareSection";
import { EmptyLine, SectionTitle } from "@/components/hub/bits";
import { resolvePalette } from "@/lib/appearance";
import { GET_HELP_KEY, type PublicSection } from "@/lib/hub/pages";
import { getPublicSections } from "@/server/services/publicHub";
import { getSettings } from "@/server/services/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Injury Care: Recover" };

const detail = (s: PublicSection) => {
  const steps = new Set(s.exercises.map((e) => e.group).filter(Boolean)).size;
  const parts = [steps > 1 ? `${steps} steps` : "", s.exercises.some((e) => e.sets || e.reps) ? `${s.exercises.length} exercises` : `${s.exercises.length} steps`];
  return parts.filter(Boolean).join(", ");
};

export default async function RecoverPage() {
  const [sections, settings] = await Promise.all([getPublicSections("recover"), getSettings()]);
  const color = resolvePalette(settings.appearance).colors.primary;
  const help = sections.find((s) => s.key === GET_HELP_KEY);
  const rest = sections.filter((s) => s !== help);
  const plans = rest.filter((s) => s.exercises.length);
  // Text cards keep their order around the plans: general advice before them, the rest after.
  const first = rest.indexOf(plans[0]);
  const texts = rest.filter((s) => !s.exercises.length);
  const before = texts.filter((s) => first < 0 || rest.indexOf(s) < first);
  const after = texts.filter((s) => !before.includes(s));
  return (
    <div className="space-y-5">
      <CareHeader tab="recover" />
      {help ? <CareText section={help} alert /> : null}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:items-start">
        <BodyMap title="What hurts?" sections={plans} color={color} />
        {before.map((s) => (
          <CareText key={s.key} section={s} />
        ))}
      </div>
      {plans.length ? (
        <section aria-labelledby="plans-heading" className="space-y-2">
          <SectionTitle id="plans-heading">Step-by-step plans</SectionTitle>
          {plans.map((s) => (
            <CarePlan key={s.key} id={s.key} title={s.title} detail={detail(s)}>
              <CareExercises section={s} color={color} />
            </CarePlan>
          ))}
        </section>
      ) : null}
      {after.length ? (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          {after.map((s) => (
            <CareText key={s.key} section={s} />
          ))}
        </div>
      ) : null}
      {sections.length ? null : <EmptyLine>Recovery steps will be posted here.</EmptyLine>}
    </div>
  );
}
