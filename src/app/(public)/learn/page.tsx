import Link from "next/link";
import { EmptyLine, HubButton, PageTitle } from "@/components/hub/bits";
import { summarize } from "@/lib/hub/posts";
import { getPublicSections } from "@/server/services/publicHub";

export const dynamic = "force-dynamic";
export const metadata = { title: "Learn Fencing" };

/** First ordinary sentence of a topic (headings and lists skipped). */
function teaser(body: string): string {
  const p = body.split(/\n{2,}/).find((b) => !/^\s*(\*\*[^*]+\*\*\s*$|[-*•]\s|\d+[.)]\s|\*\*[^*]+:\*\*)/.test(b));
  return p ? summarize(p, 1, 160) : "";
}

export default async function LearnPage() {
  const sections = await getPublicSections("learn");
  const first = sections.find((s) => s.key === "first-meet");
  const rest = sections.filter((s) => s !== first);
  return (
    <div className="space-y-5">
      <PageTitle title="Learn Fencing">For parents and new fencers. No experience needed.</PageTitle>
      {sections.length === 0 ? <EmptyLine>Guides to the sport will be posted here.</EmptyLine> : null}
      {first ? (
        <section className="on-dark hub-stripe space-y-3 rounded-xl border-t-[6px] border-gl-red bg-gl-blue p-5 text-white shadow-md sm:p-7">
          <p className="font-display text-lg font-bold uppercase tracking-wide">Start here</p>
          <h2 className="font-display text-4xl font-bold leading-none sm:text-5xl">{first.title}</h2>
          <p className="max-w-prose text-base text-blue-50">What you will see, how the score works, where to look and when to cheer.</p>
          <HubButton href={`/learn/${first.key}`} variant="onDark">
            Read this first
          </HubButton>
        </section>
      ) : null}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rest.map((s) => (
          <li key={s.key}>
            <Link href={`/learn/${s.key}`} className="group flex h-full flex-col rounded-lg border border-slate-200 border-t-4 border-t-gl-blue bg-white p-4 shadow-sm hover:border-t-gl-red hover:shadow-md">
              <span className="font-display text-2xl font-bold leading-tight text-gl-blue group-hover:underline">{s.title}</span>
              <span className="mt-1 block text-base text-slate-700">{s.key === "glossary" ? "Look up any fencing word you hear." : teaser(s.body)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
