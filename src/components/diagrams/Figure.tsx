import type { ReactNode } from "react";

/** Frame of every drawing: an SVG with a written description for screen readers, and a caption. */
export function Figure({ id, title, desc, viewBox, caption, children }: { id: string; title: string; desc: string; viewBox: string; caption?: ReactNode; children: ReactNode }) {
  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <figcaption className="mb-2 font-display text-xl font-bold leading-tight text-gl-blue">{title}</figcaption>
      <svg viewBox={viewBox} role="img" aria-labelledby={`${id}-desc`} className="mx-auto block h-auto w-full max-w-md" fontFamily="var(--font-sans)" fill="#0f172a">
        <title id={`${id}-desc`}>{desc}</title>
        {children}
      </svg>
      {caption ? <div className="mt-2 text-sm leading-relaxed text-slate-700">{caption}</div> : null}
    </figure>
  );
}
