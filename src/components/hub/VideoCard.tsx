"use client";

import { useState } from "react";
import { cx } from "@/components/ui";

/** A thumbnail first; the player (youtube-nocookie.com) loads only when someone taps it, and then gets a row to itself. */
export function VideoCard({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const [thumb, setThumb] = useState(true);
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  return (
    <figure className={cx("overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm", playing && "col-span-full max-w-3xl")}>
      <div className="relative aspect-video bg-gl-blue-dark">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Play video: ${title}`} className="group absolute inset-0 h-full w-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- small remote thumbnail, already allowed by the security policy; without it the panel stays plain */}
            {thumb ? <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" onError={() => setThumb(false)} className="h-full w-full object-cover opacity-90" /> : null}
            <span aria-hidden className="absolute left-1/2 top-1/2 flex h-10 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl bg-gl-red text-lg text-white shadow-lg group-hover:bg-gl-red-dark sm:h-14 sm:w-20 sm:text-2xl">
              ▶
            </span>
          </button>
        )}
      </div>
      <figcaption className="px-3 py-2.5 text-sm">
        <span className="mb-1 block font-semibold text-slate-900">{title}</span>
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-gl-blue underline underline-offset-2">
          Watch on YouTube
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </figcaption>
    </figure>
  );
}
