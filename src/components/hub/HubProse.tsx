import { Fragment } from "react";
import { RichText } from "@/components/RichText";

const HEADING = /^\*\*([^*]+)\*\*$/;

interface Part {
  heading: string | null;
  text: string;
}

/** Text split at its small headings: a line that is only **bold**. */
function splitParts(text: string): Part[] {
  const parts: Part[] = [];
  let heading: string | null = null;
  let buffer: string[] = [];
  const flush = () => {
    if (heading !== null || buffer.length) parts.push({ heading, text: buffer.join("\n\n") });
    buffer = [];
  };
  for (const block of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const m = HEADING.exec(lines[0].trim());
    if (m) {
      flush();
      heading = m[1];
      if (lines.length > 1) buffer.push(lines.slice(1).join("\n"));
    } else buffer.push(block);
  }
  flush();
  return parts;
}

/** Coach-written page text. With `columns`, each heading and its text is a column on wide screens. */
export function HubProse({ text, headingLevel = 3, columns }: { text: string; headingLevel?: 2 | 3 | 4; columns?: boolean }) {
  if (!text.trim()) return null;
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const parts = splitParts(text).map((p, i) => {
    const body = (
      <>
        {p.heading !== null ? <H className="pt-2 font-display text-xl font-bold leading-tight text-slate-900 first:pt-0">{p.heading}</H> : null}
        <RichText text={p.text} className="space-y-3 text-base leading-relaxed text-slate-800" />
      </>
    );
    return columns ? (
      <div key={i} className="space-y-3">
        {body}
      </div>
    ) : (
      <Fragment key={i}>{body}</Fragment>
    );
  });
  return <div className={columns ? "grid gap-x-8 gap-y-4 md:grid-cols-2" : "max-w-prose space-y-3"}>{parts}</div>;
}
