"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A recovery plan that opens when it is picked: from the drawing, the list, a
 * link somebody sent (#ankle-sprain), or a tap on its bar.
 */
export function CarePlan({ id, title, detail, children }: { id: string; title: string; detail: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const show = () => {
      if (!ref.current) return;
      ref.current.open = true;
      ref.current.scrollIntoView();
    };
    const onHash = () => {
      if (window.location.hash === `#${id}`) show();
    };
    // A second tap on the same link changes no address, so the tap itself is what counts.
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("a")?.getAttribute("href") === `#${id}`) window.setTimeout(show, 0);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, [id]);
  return (
    <details ref={ref} id={id} data-testid="care-plan" className="group overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <summary className="on-dark keep-color flex min-h-14 items-center justify-between gap-3 bg-gl-blue px-3 py-2 text-white sm:px-4">
        <span>
          <span className="block font-display text-xl font-bold uppercase leading-tight tracking-tight sm:text-2xl">{title}</span>
          <span className="block text-sm text-blue-50">{detail}</span>
        </span>
        <span aria-hidden className="text-2xl leading-none transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      {children}
    </details>
  );
}
