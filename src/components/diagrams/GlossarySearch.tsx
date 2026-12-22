"use client";

import { useState } from "react";
import type { GlossaryTerm } from "@/lib/hub/pages";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A searchable list of terms. Accents don't matter: "epee" finds "Épée". */
export function GlossarySearch({ terms }: { terms: GlossaryTerm[] }) {
  const [q, setQ] = useState("");
  const needle = plain(q.trim());
  const found = terms
    .filter((t) => !needle || plain(`${t.term} ${t.meaning}`).includes(needle))
    // Words that match in the name come first.
    .sort((a, b) => (needle ? Number(plain(b.term).includes(needle)) - Number(plain(a.term).includes(needle)) : 0));
  return (
    <div className="max-w-3xl space-y-3">
      <label className="block">
        <span className="mb-1 block text-base font-semibold text-slate-900">Find a word</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" className="h-12 w-full rounded-md border border-slate-400 bg-white px-3 text-base" />
      </label>
      <p role="status" className="text-sm text-slate-700">
        {found.length === 0 ? "No match. Try a shorter word." : `${found.length} ${found.length === 1 ? "word" : "words"}`}
      </p>
      <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white empty:hidden">
        {found.map((t) => (
          <div key={t.term} className="gap-4 px-4 py-3 sm:grid sm:grid-cols-[11rem_1fr]">
            <dt className="text-base font-bold text-gl-blue">{t.term}</dt>
            <dd className="text-base text-slate-800">{t.meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
