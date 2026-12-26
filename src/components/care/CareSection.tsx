import { Diagram } from "@/components/diagrams";
import { HubProse } from "@/components/hub/HubProse";
import { SectionContent } from "@/components/hub/SectionCard";
import { LinkButtons, textLinkClass } from "@/components/hub/bits";
import { VideoCard } from "@/components/hub/VideoCard";
import { ExerciseRows } from "@/components/plan/ExerciseTable";
import { cx } from "@/components/ui";
import { readableOn } from "@/lib/appearance";
import { stepGroups, type PublicSection } from "@/lib/hub/pages";
import { BODY_MAP_ID } from "./BodyMap";

/** Text, exercises, videos and links of one body area or recovery plan. */
export function CareExercises({ section, color }: { section: PublicSection; color: string }) {
  return (
    <div className="@container">
      {section.body.trim() ? (
        <div className="px-3 py-3 @xl:px-4">
          <HubProse text={section.body} />
        </div>
      ) : null}
      <ExerciseRows color={color} groups={stepGroups(section.exercises)} />
      <div className={cx("space-y-3 border-t border-slate-200 px-3 py-3 @xl:px-4", !(section.diagrams.length || section.videos.length || section.links.length) && "no-print")}>
        {section.diagrams.map((d) => (
          <Diagram key={d} name={d} text={section.body} />
        ))}
        {section.videos.length ? (
          <div className="grid gap-3 @xl:grid-cols-2">
            {section.videos.map((v, i) => (
              <VideoCard key={`${v.id}-${i}`} id={v.id} title={v.title} />
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <LinkButtons links={section.links} />
          <a href={`#${BODY_MAP_ID}`} className={cx(textLinkClass, "no-print ml-auto inline-flex min-h-11 items-center text-sm")}>
            ↑ All spots
          </a>
        </div>
      </div>
    </div>
  );
}

/** A body area on the Prevent tab: always open, in the color of the Injury prevention theme. */
export function CareArea({ section, color }: { section: PublicSection; color: string }) {
  return (
    <section id={section.key} aria-labelledby={`${section.key}-title`} data-testid="care-area" className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm print:break-inside-avoid print:shadow-none">
      <h2 id={`${section.key}-title`} className="keep-color px-3 py-2 font-display text-xl font-bold uppercase leading-tight tracking-tight sm:px-4 sm:text-2xl" style={{ background: color, color: readableOn(color) }}>
        {section.title}
      </h2>
      <CareExercises section={section} color={color} />
    </section>
  );
}

/** A section without exercises. `alert` is the "get help first" list, which has to stand out. */
export function CareText({ section, alert }: { section: PublicSection; alert?: boolean }) {
  return (
    <section
      id={section.key}
      aria-labelledby={`${section.key}-title`}
      className={cx("space-y-3 rounded-lg bg-white p-4 shadow-sm print:break-inside-avoid print:shadow-none", alert ? "border-2 border-red-700" : "border border-slate-200")}
    >
      <h2 id={`${section.key}-title`} className={cx("font-display text-2xl font-bold uppercase leading-tight tracking-tight", alert ? "text-red-800" : "text-gl-blue")}>
        {section.title}
      </h2>
      <SectionContent section={section} columns={alert} />
    </section>
  );
}
