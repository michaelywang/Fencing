import { RichText } from "@/components/RichText";

const HEADING = /^\*\*([^*]+)\*\*$/;

/** Coach-written page text. A line that is only **bold** becomes a small heading. */
export function HubProse({ text, headingLevel = 3 }: { text: string; headingLevel?: 2 | 3 | 4 }) {
  if (!text.trim()) return null;
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const parts: Array<{ heading?: string; text?: string }> = [];
  let buffer: string[] = [];
  const flush = () => {
    if (buffer.length) parts.push({ text: buffer.join("\n\n") });
    buffer = [];
  };
  for (const block of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const m = HEADING.exec(lines[0].trim());
    if (m) {
      flush();
      parts.push({ heading: m[1] });
      if (lines.length > 1) buffer.push(lines.slice(1).join("\n"));
    } else buffer.push(block);
  }
  flush();
  return (
    <div className="max-w-prose space-y-3">
      {parts.map((p, i) =>
        p.heading ? (
          <H key={i} className="pt-2 font-display text-xl font-bold leading-tight text-slate-900 first:pt-0">
            {p.heading}
          </H>
        ) : (
          <RichText key={i} text={p.text} className="space-y-3 text-base leading-relaxed text-slate-800" />
        ),
      )}
    </div>
  );
}
