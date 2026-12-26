"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { readableOn } from "@/lib/appearance";
import { THEME_WEAPONS, THEME_WEAPON_LABEL } from "@/lib/curriculum";
import { drillInputFromBlock, type LibraryDrill } from "@/lib/drills";
import { blockFromText, doseText, exerciseText, isDetailed, longerText, themeOf, type ExerciseText, type ThemeRef } from "@/lib/exercises";
import { safeUrl } from "@/lib/text";
import type { Weapon } from "@/lib/weapons";
import { WeaponTag } from "@/components/badges";
import { useCurriculum } from "@/components/CurriculumContext";
import { FiledUnder } from "@/components/curriculum/FiledUnder";
import { DoseFields, VideoField } from "@/components/editor/DoseFields";
import { TextArea, TextField } from "@/components/editor/fields";
import { WhoPicker } from "@/components/editor/WhoPicker";
import { Button, EmptyState, Notice, Spinner, cx, inputClass } from "@/components/ui";
import { Modal, useToast } from "./CoachContext";
import { useTrack } from "./TrackBar";

type LibraryRow = LibraryDrill & { deletedAt: string | null; externalRef: string | null; trackId?: string | null };
interface Entry extends ExerciseText {
  row: LibraryRow;
  theme: ThemeRef | null;
  category: { id: string; name: string } | null;
}

const blockOf = (d: LibraryDrill) => ({ ...d.details, title: d.title, category: d.category, notes: "" });

export function ExerciseLibrary() {
  const toast = useToast();
  const { trackId, track } = useTrack();
  const { curriculum } = useCurriculum();
  const [q, setQ] = useState("");
  const [themeId, setThemeId] = useState("");
  const [rows, setRows] = useState<LibraryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ entry: Entry | null } | null>(null);

  const load = useCallback(() => {
    api<{ drills: LibraryRow[] }>(`/api/drills?${new URLSearchParams({ track: trackId })}`)
      .then((r) => {
        setRows(r.drills);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load the library."));
  }, [trackId]);
  useEffect(load, [load]);

  const entries = useMemo(
    () =>
      (rows ?? []).map((row): Entry => {
        const at = themeOf(blockOf(row), curriculum);
        return { row, ...exerciseText(blockOf(row)), theme: at?.theme ?? null, category: at?.category ?? null };
      }),
    [rows, curriculum],
  );
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((e) => (!themeId || e.theme?.id === themeId) && words.every((w) => `${e.name} ${e.description} ${e.theme?.name ?? ""} ${e.category?.name ?? ""}`.toLowerCase().includes(w)));
  const order = new Map(curriculum.themes.map((t, i) => [t.id, THEME_WEAPONS.indexOf(t.weapon) * 1000 + i]));
  const byTheme = new Map<string, Entry[]>();
  for (const e of shown) byTheme.set(e.theme?.key ?? "none", [...(byTheme.get(e.theme?.key ?? "none") ?? []), e]);
  const groups = [...byTheme.values()].sort((a, b) => (order.get(a[0].theme?.id ?? "") ?? 1e6) - (order.get(b[0].theme?.id ?? "") ?? 1e6));

  async function promote(d: LibraryRow) {
    if (!window.confirm(`Add “${d.title}” to the shared library, so every track can use it?`)) return;
    try {
      await api(`/api/drills/${d.id}/promote`, { body: {} });
      toast({ message: `“${d.title}” is in the shared library now.`, tone: "success" });
      load();
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Could not share the exercise.", tone: "error" });
    }
  }

  async function remove(d: LibraryRow) {
    try {
      await api(`/api/drills/${d.id}`, { method: "DELETE" });
      load();
      toast({
        message: `Deleted “${d.title}”. Practices that use it keep their copies.`,
        action: { label: "Undo", onClick: () => void api(`/api/drills/${d.id}/restore`, { body: {} }).then(load) },
      });
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Delete failed.", tone: "error" });
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold text-slate-900">Exercise library</h1>
        <Button variant="primary" onClick={() => setEditing({ entry: null })}>
          + New exercise
        </Button>
      </div>
      <p className="max-w-prose text-sm text-slate-700">Exercises you use often. They are suggested while you type in a practice. Each practice gets its own copy, so changing one here never changes a practice.</p>
      {entries.length ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
          <input aria-label="Search" className={cx(inputClass, "min-w-[12rem] flex-1")} placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Theme" className={cx(inputClass, "w-auto max-w-56")} value={themeId} onChange={(e) => setThemeId(e.target.value)}>
            <option value="">All themes</option>
            {THEME_WEAPONS.map((w) => {
              const list = curriculum.themes.filter((t) => t.weapon === w && entries.some((e) => e.theme?.id === t.id));
              return list.length ? (
                <optgroup key={w} label={w === "all" ? "Everyone" : THEME_WEAPON_LABEL[w]}>
                  {list.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {rows === null && !error ? <Spinner label="Loading exercises" /> : null}
      {rows && !entries.length ? (
        <EmptyState title="No exercises saved yet" action={<Button variant="primary" onClick={() => setEditing({ entry: null })}>+ New exercise</Button>}>
          Add one here, or open an exercise in any practice and choose “Save to library”.
        </EmptyState>
      ) : null}
      {entries.length && !shown.length ? <p className="text-sm text-slate-700">Nothing matches. Try another word or theme.</p> : null}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {groups.map((list) => {
          const theme = list[0].theme;
          const color = theme?.color ?? "#64748b";
          return (
            <section key={theme?.key ?? "none"} aria-label={theme?.name ?? "No theme"} className="overflow-hidden rounded-lg border border-slate-300 bg-white">
              <h2 className="px-3 py-1.5 font-display text-xl font-bold uppercase leading-tight tracking-tight" style={{ background: color, color: readableOn(color) }}>
                {theme?.name ?? "No theme"}
              </h2>
              <ul>
                {list.map((e) => {
                  const dose = doseText(e);
                  return (
                    <li key={e.row.id} className="flex items-start gap-2 border-t border-slate-200 py-1.5 pl-3 pr-2 first:border-t-0" data-testid="library-exercise">
                      <div className="min-w-0 flex-1 text-sm leading-snug text-slate-600">
                        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-[15px] font-semibold text-slate-900">{e.name}</span>
                          {dose ? <span className="font-bold tabular-nums text-gl-blue">{dose}</span> : null}
                          {e.row.weapons.map((w) => (
                            <WeaponTag key={w} weapon={w} />
                          ))}
                          {e.links.length ? <span className="text-xs font-semibold">▶ Video</span> : null}
                          {e.row.isDemo ? <span className="rounded bg-fuchsia-100 px-1 text-xs font-semibold text-fuchsia-900">Demo</span> : null}
                        </p>
                        {e.category ? <p>{e.category.name}</p> : null}
                        {e.repsNote ? <p>* {e.repsNote}</p> : null}
                        {e.description ? <p>{e.description}</p> : null}
                        {e.row.trackId ? (
                          <p>
                            Only in {track?.name ?? "this track"}.{" "}
                            <button type="button" className="font-semibold text-gl-blue underline" onClick={() => void promote(e.row)}>
                              Share with every track…
                            </button>
                          </p>
                        ) : null}
                      </div>
                      <Button size="sm" onClick={() => setEditing({ entry: e })} aria-label={`Edit ${e.name}`}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" className="text-red-700" onClick={() => void remove(e.row)} aria-label={`Delete ${e.name}`}>
                        ✕
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      {editing ? (
        <LibraryForm
          entry={editing.entry}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}

function LibraryForm({ entry, onClose, onSaved }: { entry: Entry | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { curriculum } = useCurriculum();
  const row = entry?.row ?? null;
  const longer = row && isDetailed(blockOf(row)) ? longerText(blockOf(row)) : [];
  const [d, setD] = useState({
    name: entry?.name ?? "",
    description: entry?.description ?? "",
    sets: entry?.sets ?? "",
    reps: entry?.reps ?? "",
    repsNote: entry?.repsNote ?? "",
    video: entry?.links[0]?.url ?? "",
    weapons: (row?.weapons ?? []) as Weapon[],
    themeId: entry?.theme?.id ?? null,
    categoryId: entry?.category?.id ?? null,
    coachNotes: row?.coachNotes ?? "",
  });
  const set = (patch: Partial<typeof d>) => setD((x) => ({ ...x, ...patch }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const links = safeUrl(d.video) ? [{ label: entry?.links[0]?.label ?? "", url: d.video }, ...(entry?.links.slice(1) ?? [])] : [];
    // Text from the older, longer format isn't lost: it moves to the coaches' note.
    const kept = longer.length ? `${d.coachNotes.trim() ? "\n\n" : ""}Longer version:\n${longer.map((l) => `${l.label}: ${l.text}`).join("\n")}` : "";
    const drill = {
      ...drillInputFromBlock(blockFromText({ ...d, links }, curriculum)),
      ...(row ? { skills: row.skills, level: row.level, tags: row.tags, equipment: row.equipment } : {}),
      coachNotes: d.coachNotes.trim() + kept,
    };
    try {
      if (row) await api(`/api/drills/${row.id}`, { method: "PUT", body: { baseVersion: row.version, drill } });
      else await api("/api/drills", { body: { drill } });
      toast({ message: row ? `Saved “${d.name.trim()}”.` : `Added “${d.name.trim()}” to the library.`, tone: "success" });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? (e.isConflict ? "Another coach changed this exercise since you opened it. Close it and open it again to see their version." : e.message) : "Save failed.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={row ? `Edit “${entry!.name}”` : "New exercise"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || !d.name.trim()}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField label="Exercise" value={d.name} onChange={(name) => set({ name })} placeholder="e.g. Advance lunge" />
        <DoseFields value={d} onChange={set} />
        <FiledUnder themeId={d.themeId} categoryId={d.categoryId} onChange={set} />
        <div>
          <p className="mb-0.5 text-xs font-semibold text-slate-700">Who does it</p>
          <WhoPicker value={d.weapons} onChange={(weapons) => set({ weapons })} />
        </div>
        <VideoField value={d.video} invalid={Boolean(d.video) && !safeUrl(d.video)} onChange={(video) => set({ video })} />
        <TextArea label="Note for coaches" priv rows={2} value={d.coachNotes} onChange={(coachNotes) => set({ coachNotes })} />
        {longer.length ? (
          <Notice tone="info">
            This exercise was written in the older, longer format. When you save, the short version above is kept, and the longer text moves to the note for coaches.
          </Notice>
        ) : null}
      </div>
    </Modal>
  );
}
