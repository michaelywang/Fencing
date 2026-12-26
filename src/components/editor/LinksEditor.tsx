"use client";

import { Button } from "@/components/ui";

export function LinksEditor({ links, onChange, label = "Links (YouTube or websites)" }: { links: Array<{ label: string; url: string }>; onChange: (v: Array<{ label: string; url: string }>) => void; label?: string }) {
  const field = "min-w-0 rounded-md border border-slate-300 px-2 py-1 text-sm";
  return (
    <fieldset className="rounded-md border border-slate-200 px-2 py-1.5">
      <legend className="px-1 text-xs font-semibold text-slate-700">{label}</legend>
      <div className="space-y-1.5">
        {links.map((l, i) => (
          <div key={i} className="flex flex-wrap gap-1.5">
            <input aria-label="Link label" className={`${field} flex-1`} placeholder="Label" value={l.label} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input aria-label="Link URL" className={`${field} flex-[2]`} placeholder="https://…" inputMode="url" value={l.url} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            <Button size="sm" variant="ghost" aria-label="Remove link" onClick={() => onChange(links.filter((_, j) => j !== i))}>
              ✕
            </Button>
          </div>
        ))}
        <Button size="sm" variant="ghost" className="text-gl-blue" onClick={() => onChange([...links, { label: "", url: "" }])}>
          + Add link
        </Button>
      </div>
    </fieldset>
  );
}
