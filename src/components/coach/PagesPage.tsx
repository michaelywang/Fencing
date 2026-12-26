"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSyncedState } from "@/components/hooks";
import { Button, Card, cx } from "@/components/ui";
import { api } from "@/lib/api-client";
import { HUB_PAGES, HUB_PAGE_HINT, HUB_PAGE_LABEL, sectionHref, type CoachSection, type HubPage } from "@/lib/hub/pages";
import { useToast } from "./CoachContext";
import { CoachPageHeader, messageOf } from "./hubForm";
import { ClassroomLink, QuickAdd } from "./ResourceTools";
import { SectionEditor } from "./SectionEditor";
import { asInput, contents, isEmpty } from "./sectionDraft";

const TODO_SHOWN = 4;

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
      const r = await api<{ section: CoachSection }>(`/api/pages/${s.id}`, { method: "PUT", body: { baseVersion: s.version, section: asInput(s, !s.published) } });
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
      <CoachPageHeader title="Pages">Everything families read besides the schedule. Changes to a published section show on the site as soon as you save.</CoachPageHeader>

      {todo.length ? (
        <details className="overflow-hidden rounded-lg border border-amber-300 bg-amber-50" data-testid="to-finish">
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
        <Button onClick={() => open("new")}>Add a section</Button>
      </div>
      {page === "resources" ? (
        <div className="space-y-3">
          <ClassroomLink sections={sections} onSaved={replace} />
          <QuickAdd sections={sections} onSaved={replace} />
        </div>
      ) : null}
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
                  {contents(s) ? <span className="font-normal text-slate-600"> · {contents(s)}</span> : null}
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
