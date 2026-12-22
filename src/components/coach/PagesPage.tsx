"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SectionContent } from "@/components/hub/SectionCard";
import { useSyncedState } from "@/components/hooks";
import { Button, Card, Notice, cx } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import type { HubLink } from "@/lib/hub/links";
import { DIAGRAMS, DIAGRAM_LABEL, HUB_PAGES, HUB_PAGE_HINT, HUB_PAGE_LABEL, sectionHref, sectionInputSchema, type CoachSection, type DiagramKey, type HubPage, type SectionInput } from "@/lib/hub/pages";
import { useToast } from "./CoachContext";
import { CoachPageHeader, ConflictNotice, FORMAT_HINT, Field, LinksEditor, confirmDiscard, errorsByPath, fieldClass, focusFirstError, messageOf, useUnsavedWarning } from "./hubForm";

interface Draft {
  title: string;
  body: string;
  links: HubLink[];
  videos: Array<{ title: string; url: string }>;
  diagrams: DiagramKey[];
  coachNote: string;
}
const toDraft = (s: CoachSection | null): Draft => ({
  title: s?.title ?? "",
  body: s?.body ?? "",
  links: s?.links ?? [],
  videos: s?.videos.map((v) => ({ title: v.title, url: `https://www.youtube.com/watch?v=${v.id}` })) ?? [],
  diagrams: s?.diagrams ?? [],
  coachNote: s?.coachNote ?? "",
});
const toInput = (d: Draft, published: boolean) => ({
  ...d,
  links: d.links.filter((l) => l.label.trim() || l.url.trim()),
  videos: d.videos.filter((v) => v.title.trim() || v.url.trim()),
  published,
});
const stored = (s: CoachSection, published: boolean) => toInput(toDraft(s), published);

const TODO_SHOWN = 4;

/** A section with nothing to show would be an empty heading on the public page. */
const isEmpty = (s: Pick<SectionInput, "body" | "links" | "videos" | "diagrams">) => !s.body.trim() && !s.links.length && !s.videos.length && !s.diagrams.length;

export function PagesPage({ sections: loaded, initialPage }: { sections: CoachSection[]; initialPage: HubPage }) {
  const router = useRouter();
  const toast = useToast();
  const [sections, setSections] = useSyncedState(loaded);
  const [page, setPage] = useState<HubPage>(initialPage);
  const [editing, setEditing] = useState<CoachSection | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [allTodo, setAllTodo] = useState(false);
  const todo = sections.filter((s) => !s.published);
  const list = sections.filter((s) => s.page === page);

  const open = (s: CoachSection | "new", p: HubPage = page) => {
    setPage(p);
    setEditing(s);
    window.scrollTo({ top: 0 });
  };
  const replace = (s: CoachSection) => setSections((cur) => (cur.some((x) => x.id === s.id) ? cur.map((x) => (x.id === s.id ? s : x)) : [...cur, s]));

  async function togglePublished(s: CoachSection) {
    setBusy(true);
    try {
      const r = await api<{ section: CoachSection }>(`/api/pages/${s.id}`, { method: "PUT", body: { baseVersion: s.version, section: stored(s, !s.published) } });
      replace(r.section);
      toast({ tone: "success", message: r.section.published ? `“${s.title}” is on the public site.` : `“${s.title}” is off the public site.` });
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function move(i: number, by: -1 | 1) {
    const expected = list.map((s) => s.id);
    const ids = [...expected];
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    setBusy(true);
    try {
      const r = await api<{ sections: CoachSection[] }>("/api/pages/order", { method: "PUT", body: { page, ids, expected } });
      setSections(r.sections);
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(s: CoachSection) {
    if (!window.confirm(`Delete “${s.title}”? This can't be undone.`)) return;
    try {
      await api(`/api/pages/${s.id}`, { method: "DELETE", body: { baseVersion: s.version } });
      setSections((cur) => cur.filter((x) => x.id !== s.id));
      setEditing(null);
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
    }
  }

  if (editing) {
    const s = editing === "new" ? null : editing;
    return (
      <SectionEditor
        key={s ? `${s.id}-${s.version}` : "new"}
        page={page}
        section={s}
        onCancel={() => setEditing(null)}
        onSaved={(n) => {
          replace(n);
          setEditing(null);
          router.refresh();
          toast({ tone: "success", message: n.published ? "Saved. It's on the public site." : "Saved. It isn't published yet." });
        }}
        onReload={(n) => {
          replace(n);
          setEditing(n);
        }}
        onDelete={s && !s.published ? () => void remove(s) : undefined}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <CoachPageHeader title="Pages">The text families read. Changes to a published section show on the site as soon as you save.</CoachPageHeader>

      {todo.length ? (
        <details className="rounded-lg border border-amber-300 bg-amber-50" open data-testid="to-finish">
          <summary className="flex min-h-11 items-center justify-between px-4 py-2 text-base font-bold text-amber-950">
            To finish ({todo.length}) <span aria-hidden>▾</span>
          </summary>
          <ul className="grid gap-px border-t border-amber-200 bg-amber-200 sm:grid-cols-2">
            {(allTodo ? todo : todo.slice(0, TODO_SHOWN)).map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 bg-white px-4 py-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold leading-snug text-slate-900">{s.title}</p>
                  <p className="text-sm text-slate-600">{HUB_PAGE_LABEL[s.page]}</p>
                  {s.coachNote ? <p className="mt-1 text-sm text-slate-800">{s.coachNote}</p> : null}
                </div>
                <Button size="sm" aria-label={`Finish ${s.title}`} onClick={() => open(s, s.page)}>
                  Finish
                </Button>
              </li>
            ))}
          </ul>
          {todo.length > TODO_SHOWN ? (
            <button type="button" onClick={() => setAllTodo(!allTodo)} className="min-h-11 w-full border-t border-amber-200 bg-white px-4 text-left text-sm font-semibold text-gl-blue underline">
              {allTodo ? "Show fewer" : `Show all ${todo.length}`}
            </button>
          ) : null}
        </details>
      ) : null}

      <div role="group" aria-label="Choose a page" className="flex flex-wrap gap-1.5">
        {HUB_PAGES.map((p) => (
          <button key={p} type="button" aria-pressed={p === page} onClick={() => setPage(p)} className={cx("min-h-11 rounded-md border px-3.5 text-sm font-semibold", p === page ? "border-gl-blue bg-gl-blue text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50")}>
            {HUB_PAGE_LABEL[p]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-slate-700">{HUB_PAGE_HINT[page]}</p>
        <Button variant="primary" onClick={() => open("new")}>
          Add a section
        </Button>
      </div>
      <ol className="space-y-2">
        {list.map((s, i) => (
          <li key={s.id}>
            <Card as="div" className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3" data-testid="section-row">
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" className="min-w-11" disabled={busy || i === 0} aria-label={`Move ${s.title} up`} onClick={() => void move(i, -1)}>
                  ↑
                </Button>
                <Button size="sm" variant="ghost" className="min-w-11" disabled={busy || i === list.length - 1} aria-label={`Move ${s.title} down`} onClick={() => void move(i, 1)}>
                  ↓
                </Button>
              </div>
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-base font-semibold leading-snug text-slate-900">{s.title}</p>
                <p className={cx("text-sm font-semibold", s.published ? "text-emerald-800" : "text-amber-900")}>
                  {s.published ? "Published" : "Not published"}
                  {s.published ? (
                    <Link href={sectionHref(s.page, s.key)} target="_blank" className="ml-2 font-semibold text-gl-blue underline">
                      View ↗
                    </Link>
                  ) : null}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" aria-label={`Edit ${s.title}`} onClick={() => open(s)}>
                  Edit
                </Button>
                {s.published || !isEmpty(s) ? (
                  <Button size="sm" disabled={busy} aria-label={`${s.published ? "Unpublish" : "Publish"} ${s.title}`} onClick={() => void togglePublished(s)}>
                    {s.published ? "Unpublish" : "Publish"}
                  </Button>
                ) : null}
              </div>
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SectionEditor({ page, section, onCancel, onSaved, onReload, onDelete }: { page: HubPage; section: CoachSection | null; onCancel: () => void; onSaved: (s: CoachSection) => void; onReload: (s: CoachSection) => void; onDelete?: () => void }) {
  const [start] = useState(() => toDraft(section));
  const [d, setD] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ message: string; latest: CoachSection | null } | null>(null);
  const [preview, setPreview] = useState<SectionInput | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(start);
  useUnsavedWarning(dirty);
  const set = (patch: Partial<Draft>) => setD((c) => ({ ...c, ...patch }));

  function check(published: boolean): SectionInput | null {
    const r = sectionInputSchema.safeParse(toInput(d, published));
    if (!r.success) {
      setErrors(errorsByPath(r.error));
      focusFirstError();
      return null;
    }
    if (published && isEmpty(r.data)) {
      setErrors({ body: "Add text or a link before publishing" });
      return null;
    }
    setErrors({});
    return r.data;
  }

  async function save(published: boolean) {
    if (!check(published)) return;
    setBusy(true);
    setError(null);
    try {
      const body = toInput(d, published);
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
      {page === "home" ? null : (
        <Field label="Text" error={errors.body} hint={<>{FORMAT_HINT} A line that is only bold becomes a heading.</>}>
          {(p) => <textarea {...p} rows={14} className={fieldClass} value={d.body} onChange={(e) => set({ body: e.target.value })} />}
        </Field>
      )}
      {page === "home" && errors.body ? <Notice tone="error">Add a link before publishing.</Notice> : null}
      <LinksEditor links={d.links} onChange={(links) => set({ links })} max={page === "home" ? 1 : 12} errors={errors} label={page === "home" ? "Where the button goes" : "Link buttons"} />
      {page === "home" ? null : (
        <>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-900">YouTube videos</legend>
            {d.videos.map((v, i) => (
              <div key={i} className="space-y-1 rounded-md border border-slate-200 bg-slate-50 p-2">
                <div className="flex flex-col gap-1.5 sm:flex-row">
                  <input className={cx(fieldClass, "sm:max-w-56")} aria-label={`Video ${i + 1} title`} placeholder="Title" value={v.title} onChange={(e) => set({ videos: d.videos.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)) })} />
                  <input className={fieldClass} aria-label={`Video ${i + 1} YouTube link`} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" autoCapitalize="none" value={v.url} onChange={(e) => set({ videos: d.videos.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)) })} />
                  <Button variant="ghost" aria-label={`Remove video ${i + 1}`} onClick={() => set({ videos: d.videos.filter((_, n) => n !== i) })}>
                    Remove
                  </Button>
                </div>
                {errors[`videos.${i}`] ?? errors[`videos.${i}.url`] ? <p className="text-sm font-semibold text-red-800">{errors[`videos.${i}`] ?? errors[`videos.${i}.url`]}</p> : null}
              </div>
            ))}
            {d.videos.length < 6 ? (
              <Button size="sm" onClick={() => set({ videos: [...d.videos, { title: "", url: "" }] })}>
                + Add a video
              </Button>
            ) : null}
          </fieldset>
          <details className="rounded-lg border border-slate-200 bg-white p-4" open={d.diagrams.length > 0 || undefined}>
            <summary className="flex min-h-11 items-center justify-between text-sm font-semibold text-slate-900">
              Built-in drawings (up to 3) <span aria-hidden>▾</span>
            </summary>
            <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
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
        {page === "home" ? null : <Button onClick={() => setPreview(preview ? null : check(false))}>{preview ? "Hide preview" : "Preview"}</Button>}
        {onDelete ? (
          <Button variant="danger" className="ml-auto" onClick={onDelete}>
            Delete section
          </Button>
        ) : null}
      </div>
      {preview ? (
        <section aria-label="Preview" className="space-y-3 rounded-lg border-2 border-dashed border-slate-300 bg-white p-4" data-testid="section-preview">
          <h2 className="font-display text-2xl font-bold text-gl-blue">{preview.title}</h2>
          <SectionContent section={{ key: section?.key ?? "preview", ...preview }} />
        </section>
      ) : null}
    </form>
  );
}
