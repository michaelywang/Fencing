import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Diagram } from "@/components/diagrams";
import { HubProse } from "@/components/hub/HubProse";
import { LinkButtons, PageTitle, textLinkClass } from "@/components/hub/bits";
import { VideoCard } from "@/components/hub/VideoCard";
import { cx } from "@/components/ui";
import { parseGlossary } from "@/lib/hub/pages";
import { getPublicSection, getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await getPublicSection("learn", (await params).key))?.title ?? "Not found" };
}

/** One Learn Fencing topic: drawings first (beside the text on a computer), then videos and links. */
export default async function LearnTopicPage({ params }: Props) {
  const { key } = await params;
  const sections = await getPublicSections("learn");
  const i = sections.findIndex((s) => s.key === key);
  if (i < 0) notFound();
  const s = sections[i];
  const prev = sections[i - 1];
  const next = sections[i + 1];
  const drawings = s.diagrams.filter((d) => d !== "glossary");
  const glossary = s.diagrams.includes("glossary") && parseGlossary(s.body).length > 0;
  return (
    <div className="space-y-6">
      <nav aria-label="Back">
        <Link href="/learn" className={textLinkClass}>
          ← Learn Fencing
        </Link>
      </nav>
      <PageTitle title={s.title} />
      {glossary ? (
        <Diagram name="glossary" text={s.body} />
      ) : (
        <div className={cx("space-y-6", drawings.length > 0 && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-10 lg:space-y-0")}>
          {drawings.length ? (
            <div className="space-y-5 lg:order-2">
              {drawings.map((d) => (
                <Diagram key={d} name={d} text={s.body} />
              ))}
            </div>
          ) : null}
          <HubProse text={s.body} headingLevel={2} />
        </div>
      )}
      {s.videos.length ? (
        <section aria-label="Videos" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {s.videos.map((v, i) => (
            <VideoCard key={`${v.id}-${i}`} id={v.id} title={v.title} />
          ))}
        </section>
      ) : null}
      <LinkButtons links={s.links} />
      <nav aria-label="More topics" className="flex flex-wrap justify-between gap-3 border-t-2 border-slate-200 pt-4 text-base">
        {prev ? (
          <Link href={`/learn/${prev.key}`} className={textLinkClass}>
            ← {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/learn/${next.key}`} className={textLinkClass}>
            Next: {next.title} →
          </Link>
        ) : null}
      </nav>
    </div>
  );
}
