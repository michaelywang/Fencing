"use client";

import { useState } from "react";
import { CareExercises } from "@/components/care/CareSection";
import { SectionContent } from "@/components/hub/SectionCard";
import { Button, Notice, cx } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { PRESETS } from "@/lib/appearance";
import { CLASSROOM_KEY, DIAGRAMS, DIAGRAM_LABEL, HUB_PAGE_LABEL, MAX_LINKS, MAX_VIDEOS, hasExercises, sectionInputSchema, type CoachSection, type HubPage, type SectionInput } from "@/lib/hub/pages";
import { ConflictNotice, FORMAT_HINT, Field, LinksEditor, confirmDiscard, errorsByPath, fieldClass, focusFirstError, messageOf, useUnsavedWarning } from "./hubForm";
import { SectionExercises } from "./SectionExercises";
import { isEmpty, tidy, toDraft, type SectionDraft } from "./sectionDraft";

/** One section of a public page: its text, exercises, links, videos and drawings. */
export function SectionEditor({ page, section, onCancel, onSaved, onReload, onDelete }: { page: HubPage; section: CoachSection | null; onCancel: () => void; onSaved: (s: CoachSection) => void; onReload: (s: CoachSection) => void; onDelete?: () => void }) {
  const [start] = useState(() => toDraft(section));
  const [d, setD] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ message: string; latest: CoachSection | null } | null>(null);
  const [preview, setPreview] = useState<SectionInput | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(start);
  useUnsavedWarning(dirty);
  const set = (patch: Partial<SectionDraft>) => setD((c) => ({ ...c, ...patch }));
  const button = page === "home";
  const withExercises = hasExercises(page);

  /** Checks the form. Rows left blank are dropped first, so a message always sits on the row it is about. */
  function check(published: boolean): { checked: SectionInput; body: SectionDraft } | null {
    const body = tidy(d);
    setD(body);
    const r = sectionInputSchema.safeParse({ ...body, published });
    if (!r.success) {
      setErrors(errorsByPath(r.error));
      focusFirstError();
      return null;
    }
    if (published && isEmpty(r.data)) {
      setErrors({ body: withExercises ? "Add text or an exercise before publishing" : "Add text or a link before publishing" });
      return null;
    }
    setErrors({});
    return { checked: r.data, body };
  }

  async function save(published: boolean) {
    const ok = check(published);
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const body = { ...ok.body, published };
      const r = section
        ? await api<{ section: CoachSection }>(`/api/pages/${section.id}`, { method: "PUT", body: { baseVersion: section.version, section: body } })
        : await api<{ section: CoachSection }>("/api/pages", { body: { page, section: body } });
      onSaved(r.section);
    } catch (e) {
      if (e instanceof ApiError && e.isConflict) setConflict({ message: e.message, latest: (e.details as { section?: CoachSection } | null)?.section ?? null });
      else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ? { key: section?.key ?? "preview", ...preview } : null;
  return (
    <form
      className="mx-auto max-w-3xl space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(section?.published ?? false);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-600">{HUB_PAGE_LABEL[page]}</p>
          <h1 className="text-2xl font-bold text-slate-900">{section ? "Edit section" : "New section"}</h1>
        </div>
        <Button variant="ghost" onClick={() => confirmDiscard(dirty) && onCancel()}>
          Cancel
        </Button>
      </div>
      {conflict ? <ConflictNotice message={conflict.message} onReload={() => (conflict.latest ? onReload(conflict.latest) : onCancel())} /> : null}
      <Field label="Title" error={errors.title}>
        {(p) => <input {...p} className={fieldClass} maxLength={120} value={d.title} onChange={(e) => set({ title: e.target.value })} />}
      </Field>
      {button ? null : (
        <Field label="Text" error={errors.body} hint={<>{FORMAT_HINT} A line that is only bold becomes a heading.</>}>
          {(p) => <textarea {...p} rows={withExercises && d.exercises.length ? 6 : 12} className={cx(fieldClass, "field-sizing-content max-h-[70dvh]")} value={d.body} onChange={(e) => set({ body: e.target.value })} />}
        </Field>
      )}
      {button && errors.body ? <Notice tone="error">Add a link before publishing.</Notice> : null}
      {withExercises ? <SectionExercises list={d.exercises} onChange={(exercises) => set({ exercises })} errors={errors} /> : null}
      <LinksEditor
        links={d.links}
        onChange={(links) => set({ links })}
        max={button ? 1 : MAX_LINKS}
        errors={errors}
        label={button ? "Where the button goes" : section?.key === CLASSROOM_KEY && page === "resources" ? "Links (the first one is the button on Home)" : "Links"}
      />
      {button ? null : (
        <>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-900">YouTube videos</legend>
            {d.videos.map((v, i) => {
              const err = errors[`videos.${i}`] ?? errors[`videos.${i}.url`];
              return (
                <div key={i} className="space-y-1 rounded-md border border-slate-200 bg-slate-50 p-2">
                  <div className="flex flex-col gap-1.5 sm:flex-row">
                    <input className={cx(fieldClass, "sm:max-w-56")} aria-label={`Video ${i + 1} title`} placeholder="Title" value={v.title} onChange={(e) => set({ videos: d.videos.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)) })} />
                    <input className={fieldClass} aria-label={`Video ${i + 1} YouTube link`} aria-invalid={err ? true : undefined} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" autoCapitalize="none" value={v.url} onChange={(e) => set({ videos: d.videos.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)) })} />
                    <Button variant="ghost" aria-label={`Remove video ${i + 1}`} onClick={() => set({ videos: d.videos.filter((_, n) => n !== i) })}>
                      Remove
                    </Button>
                  </div>
                  {err ? <p className="text-sm font-semibold text-red-800">{err}</p> : null}
                </div>
              );
            })}
            {d.videos.length < MAX_VIDEOS ? (
              <Button size="sm" onClick={() => set({ videos: [...d.videos, { title: "", url: "" }] })}>
                + Add a video
              </Button>
            ) : null}
          </fieldset>
          <details className="rounded-lg border border-slate-200 bg-white px-4 py-1" open={d.diagrams.length > 0 || undefined}>
            <summary className="flex min-h-11 items-center justify-between text-sm font-semibold text-slate-900">
              Built-in drawings (up to 3) <span aria-hidden>▾</span>
            </summary>
            <div className="grid gap-x-4 pb-2 sm:grid-cols-2">
              {DIAGRAMS.map((k) => (
                <label key={k} className="flex min-h-11 items-center gap-3 text-sm text-slate-900">
                  <input type="checkbox" className="h-5 w-5" checked={d.diagrams.includes(k)} disabled={!d.diagrams.includes(k) && d.diagrams.length >= 3} onChange={(e) => set({ diagrams: e.target.checked ? [...d.diagrams, k] : d.diagrams.filter((x) => x !== k) })} />
                  {DIAGRAM_LABEL[k]}
                </label>
              ))}
            </div>
          </details>
        </>
      )}
      <Field label="Private note to coaches" hint="Only coaches see this.">
        {(p) => <textarea {...p} rows={2} className={fieldClass} value={d.coachNote} onChange={(e) => set({ coachNote: e.target.value })} />}
      </Field>
      {Object.keys(errors).length ? <Notice tone="error">Check the marked fields: {Object.values(errors)[0]}.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {section?.published ? (
          <Button type="submit" variant="primary" disabled={busy}>
            Save changes
          </Button>
        ) : (
          <>
            <Button variant="primary" disabled={busy} onClick={() => void save(true)}>
              Save and publish
            </Button>
            <Button type="submit" disabled={busy}>
              Save without publishing
            </Button>
          </>
        )}
        {button ? null : <Button onClick={() => setPreview(preview ? null : (check(false)?.checked ?? null))}>{preview ? "Hide preview" : "Preview"}</Button>}
        {onDelete ? (
          <Button variant="danger" className="ml-auto" onClick={onDelete}>
            Delete section
          </Button>
        ) : null}
      </div>
      {shown ? (
        <section aria-label="Preview" className="space-y-3 rounded-lg border-2 border-dashed border-slate-300 bg-white p-4" data-testid="section-preview">
          <h2 className="font-display text-2xl font-bold text-gl-blue">{shown.title}</h2>
          {shown.exercises.length ? <CareExercises section={shown} color={PRESETS.gl.palette.colors.primary} /> : <SectionContent section={shown} />}
        </section>
      ) : null}
    </form>
  );
}
