"use client";

import { useId, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui";
import { IMAGE_ACCEPT, mediaUrl, uploadImage } from "./upload";

/** Attach one picture or diagram (photo, stick figures, a whiteboard snap) to a drill. */
export function ImageField({ imageId, onChange, label = "Picture or diagram" }: { imageId: string | null; onChange: (id: string | null) => void; label?: string }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const m = await uploadImage(file);
      onChange(m.id);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p className="mb-0.5 text-xs font-semibold text-slate-700">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        {imageId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(imageId)} alt="" className="h-20 max-w-[10rem] rounded border border-slate-200 bg-white object-contain" />
        ) : null}
        <label htmlFor={id} className="touch-target inline-flex h-8 cursor-pointer items-center rounded-md border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
          {busy ? "Uploading…" : imageId ? "Replace…" : "Upload picture…"}
        </label>
        <input id={id} type="file" accept={IMAGE_ACCEPT} className="sr-only" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        {imageId ? (
          <Button size="sm" variant="ghost" className="text-red-700" onClick={() => onChange(null)}>
            Remove
          </Button>
        ) : null}
      </div>
      {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : <p className="mt-0.5 text-[11px] text-slate-500">PNG, JPEG, GIF or WebP. Big photos are shrunk before upload.</p>}
    </div>
  );
}
