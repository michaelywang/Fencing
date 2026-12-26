import { Diagram } from "@/components/diagrams";
import { parseGlossary, type PublicSection } from "@/lib/hub/pages";
import { HubProse } from "./HubProse";
import { LinkButtons } from "./bits";
import { VideoCard } from "./VideoCard";

/** Drawings, text, videos and links of a section. */
export function SectionContent({ section, headingLevel = 3, columns }: { section: Omit<PublicSection, "exercises">; headingLevel?: 2 | 3 | 4; columns?: boolean }) {
  const glossary = section.diagrams.includes("glossary") && parseGlossary(section.body).length > 0;
  return (
    <>
      {section.diagrams.map((d) => (
        <Diagram key={d} name={d} text={section.body} />
      ))}
      {glossary ? null : <HubProse text={section.body} headingLevel={headingLevel} columns={columns} />}
      {section.videos.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {section.videos.map((v, i) => (
            <VideoCard key={`${v.id}-${i}`} id={v.id} title={v.title} />
          ))}
        </div>
      ) : null}
      <LinkButtons links={section.links} />
    </>
  );
}

/** One section on Team Guide, Team Life or Resources, with its own address (#key). */
export function SectionCard({ section }: { section: PublicSection }) {
  return (
    <section id={section.key} aria-labelledby={`${section.key}-title`} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 id={`${section.key}-title`} className="font-display text-2xl font-bold leading-tight text-gl-blue">
        {section.title}
      </h2>
      <SectionContent section={section} />
    </section>
  );
}

/** Jump links to the sections of a long page. */
export function SectionJumps({ sections }: { sections: readonly PublicSection[] }) {
  if (sections.length < 4) return null;
  return (
    <nav aria-label="On this page">
      <ul className="flex flex-wrap gap-1.5">
        {sections.map((s) => (
          <li key={s.key}>
            <a href={`#${s.key}`} className="inline-flex min-h-10 items-center rounded-full border border-slate-300 bg-white px-3.5 text-sm font-semibold text-gl-blue hover:bg-gl-blue-soft">
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
