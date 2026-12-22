"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Shown on every public page until each post's end time, also when a page stays open past it. */
export function UrgentBanner({ posts }: { posts: Array<{ id: string; title: string; until: string }> }) {
  const [ended, setEnded] = useState<readonly string[]>([]);
  useEffect(() => {
    const timers = posts.map((p) => {
      const left = Date.parse(p.until) - Date.now();
      // Browsers can't wait longer than about 24 days; such a page will have been reloaded by then.
      return window.setTimeout(() => setEnded((e) => [...e, p.id + p.until]), Math.min(Math.max(0, left), 2_000_000_000));
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [posts]);
  const shown = posts.filter((p) => !ended.includes(p.id + p.until));
  if (!shown.length) return null;
  return (
    <div role="region" aria-label="Urgent" className="no-print on-dark bg-gl-red text-white" data-testid="urgent-banner">
      <ul className="mx-auto max-w-6xl divide-y divide-white/30 px-4">
        {shown.map((p) => (
          <li key={p.id}>
            <Link href={`/news/${p.id}`} className="flex min-h-12 items-center gap-3 py-2.5 hover:underline">
              <span className="shrink-0 rounded bg-white px-2 py-0.5 font-display text-base font-bold uppercase text-gl-red">Urgent</span>
              <span className="min-w-0 flex-1 text-base font-bold leading-snug">{p.title}</span>
              <span className="shrink-0 text-sm font-semibold underline">Read</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
