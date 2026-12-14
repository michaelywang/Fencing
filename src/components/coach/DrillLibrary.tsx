"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { BLOCK_CATEGORIES, BLOCK_CATEGORY_LABEL, DRILL_LEVELS, DRILL_LEVEL_LABEL, SUGGESTED_SKILLS } from "@/lib/constants";
import type { LibraryDrill } from "@/lib/drills";
import { emptyDrillDetails, type DrillDetails } from "@/lib/schemas";
import { WEAPONS, WEAPON_LABEL, type Weapon } from "@/lib/weapons";
import { WeaponTag } from "@/components/badges";
import { Button, EmptyState, Notice, Spinner, cx, inputClass } from "@/components/ui";
import { CommaField, NumberField, SelectField, TextArea, TextField } from "@/components/editor/fields";
import { DrillEssentials, DrillMoreDetails } from "@/components/editor/DrillEssentials";
import { ThemeChip } from "@/components/curriculum/ThemeDot";
import { useCurriculum } from "@/components/CurriculumContext";
import { THEME_WEAPON_LABEL } from "@/lib/curriculum";
import { doseLabel } from "@/lib/drillText";
import { mediaUrl } from "@/components/media/upload";
import { Modal, useToast } from "./CoachContext";
import { useTrack } from "./TrackBar";

type DrillRow = LibraryDrill & { deletedAt: string | null; externalRef: string | null; trackId?: string | null };
interface Facets {
  skills: string[];
  equipment: string[];
  tags: string[];
}

interface Draft {
  title: string;
  weapons: Weapon[];
  skills: string[];
  level: LibraryDrill["level"];
  durationMin: number | null;
  equipment: string[];
  tags: string[];
  category: LibraryDrill["category"];
  details: DrillDetails;
  coachNotes: string;
}

const blankDraft = (): Draft => ({ title: "", weapons: [], skills: [], level: "all", durationMin: 15, equipment: [], tags: [], category: "technical", details: emptyDrillDetails(), coachNotes: "" });
const toDraft = (d: LibraryDrill): Draft => ({ title: d.title, weapons: d.weapons, skills: d.skills, level: d.level, durationMin: d.durationMin, equipment: d.equipment, tags: d.tags, category: d.category, details: d.details, coachNotes: d.coachNotes });

export function DrillLibrary() {
  const toast = useToast();
  const { trackId, track } = useTrack();
  const [filters, setFilters] = useState({ q: "", weapon: "", skill: "", level: "", maxDuration: "", equipment: "", tag: "" });
  const [themeFilter, setThemeFilter] = useState("");
  const [moreFilters, setMoreFilters] = useState(false);
  const { curriculum, idx } = useCurriculum();
  const [drills, setDrills] = useState<DrillRow[] | null>(null);
  const [facets, setFacets] = useState<Facets>({ skills: [], equipment: [], tags: [] });
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ drill: DrillRow | null } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    if (trackId) p.set("track", trackId);
    api<{ drills: DrillRow[] }>(`/api/drills?${p}`)
      .then((r) => {
        setDrills(r.drills);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load the library."));
  }, [filters, trackId]);

  async function promote(d: DrillRow) {
    if (!window.confirm(`Add “${d.title}” to the SHARED library (visible in every track)?`)) return;
    try {
      await api(`/api/drills/${d.id}/promote`, { body: {} });
      toast({ message: `“${d.title}” is now in the shared library.`, tone: "success" });
      load();
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Could not share the drill.", tone: "error" });
    }
  }

  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);
  useEffect(() => {
    api<Facets>("/api/drills/facets").then(setFacets).catch(() => {});
  }, [drills?.length]);

  async function remove(d: DrillRow) {
    try {
      await api(`/api/drills/${d.id}`, { method: "DELETE" });
      load();
      toast({
        message: `Deleted “${d.title}”. Practices that already use it keep their copies.`,
        action: { label: "Undo", onClick: () => void api(`/api/drills/${d.id}/restore`, { body: {} }).then(load) },
      });
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Delete failed.", tone: "error" });
    }
  }

  const set = (k: keyof typeof filters) => (v: string) => setFilters((f) => ({ ...f, [k]: v }));
  const anyFilter = Object.values(filters).some(Boolean);
  const shown = drills?.filter((d) => !themeFilter || (themeFilter === "none" ? !d.details.themeId : d.details.themeId === themeFilter));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold text-slate-900">Drill library</h1>
        <Button variant="primary" onClick={() => setEditing({ drill: null })}>
          + New drill
        </Button>
      </div>
      <p className="text-sm text-slate-600">
        Build drills once, then insert them into practices from the editor (<strong>+ From drill library</strong>). Each insert is an independent, editable copy — editing a drill here never changes practices that already use it.
        This is the shared library; drills marked “Only in {track?.name}” came from imports or experiments in that track and are not shared until you choose to.
      </p>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
        <input aria-label="Search" className={cx(inputClass, "min-w-[12rem] flex-1")} placeholder="Search drills…" value={filters.q} onChange={(e) => set("q")(e.target.value)} />
        <div className="w-36"><FilterSelect label="Weapon" value={filters.weapon} onChange={set("weapon")} options={WEAPONS.map((w) => [w, WEAPON_LABEL[w]])} /></div>
        <select aria-label="Theme" className={cx(inputClass, "w-56")} value={themeFilter} onChange={(e) => setThemeFilter(e.target.value)}>
          <option value="">Theme: any</option>
          <option value="none">Not filed under a theme</option>
          {(["all", "foil", "epee", "saber"] as const).map((w) => (
            <optgroup key={w} label={THEME_WEAPON_LABEL[w]}>
              {curriculum.themes
                .filter((t) => t.weapon === w && !t.archived)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <Button size="sm" variant="ghost" onClick={() => setMoreFilters((v) => !v)} aria-expanded={moreFilters}>
          {moreFilters ? "Fewer filters" : "More filters"}
        </Button>
        {anyFilter || themeFilter ? (
          <Button size="sm" variant="ghost" onClick={() => { setFilters({ q: "", weapon: "", skill: "", level: "", maxDuration: "", equipment: "", tag: "" }); setThemeFilter(""); }}>
            Clear filters
          </Button>
        ) : null}
        {moreFilters ? (
          <div className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <FilterSelect label="Skill" value={filters.skill} onChange={set("skill")} options={facets.skills.map((s) => [s, s])} />
            <FilterSelect label="Level" value={filters.level} onChange={set("level")} options={[["beginner", "Beginner"], ["intermediate", "Intermediate"], ["experienced", "Experienced"]]} />
            <FilterSelect label="Max length" value={filters.maxDuration} onChange={set("maxDuration")} options={[["10", "≤ 10 min"], ["15", "≤ 15 min"], ["20", "≤ 20 min"], ["30", "≤ 30 min"], ["45", "≤ 45 min"]]} />
            <FilterSelect label="Equipment" value={filters.equipment} onChange={set("equipment")} options={facets.equipment.map((s) => [s, s])} />
            <FilterSelect label="Tag" value={filters.tag} onChange={set("tag")} options={facets.tags.map((s) => [s, s])} />
          </div>
        ) : null}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {drills === null && !error ? <Spinner label="Loading drills" /> : null}
      {shown && shown.length === 0 ? (
        <EmptyState title={anyFilter ? "No drills match these filters" : "The library is empty"} action={<Button variant="primary" onClick={() => setEditing({ drill: null })}>+ New drill</Button>}>
          {anyFilter ? "Try clearing a filter." : "Add drills here, or import a whole library from a file on the Import page."}
        </EmptyState>
      ) : null}
      <ul className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
        {shown?.map((d) => {
          const th = idx.theme(d.details.themeId);
          const dose = doseLabel(d.details);
          const summary = d.details.summary || d.details.objective;
          return (
            <li key={d.id} className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white" data-testid="drill-card">
              <div className="h-1.5" style={{ background: th?.color ?? "#e2e8f0" }} aria-hidden />
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-bold leading-snug text-slate-900">
                      {d.title}
                      {dose ? <span className="ml-1.5 whitespace-nowrap rounded bg-slate-800 px-1.5 py-0.5 align-middle text-[11px] font-bold text-white">{dose}</span> : null}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-600">
                      {d.weapons.length ? d.weapons.map((w) => <WeaponTag key={w} weapon={w} />) : <span className="rounded bg-shared px-1 font-bold text-white">All weapons</span>}
                      {d.durationMin ? <span>· {d.durationMin} min</span> : null}
                      {d.isDemo ? <span className="rounded bg-fuchsia-100 px-1 font-semibold text-fuchsia-900">Demo</span> : null}
                      {d.trackId ? (
                        <button type="button" className="rounded bg-amber-100 px-1 font-semibold text-amber-900 underline" title="Track-only drill — click to add it to the shared library" onClick={() => void promote(d)}>
                          Only in {track?.name} · share…
                        </button>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" onClick={() => setEditing({ drill: d })}>
                      Edit
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => remove(d)} aria-label={`Delete ${d.title}`}>
                      ✕
                    </Button>
                  </div>
                </div>
                {th ? <ThemeChip themeId={d.details.themeId} categoryId={d.details.categoryId} /> : <span className="text-[11px] italic text-slate-500">Not filed under a theme</span>}
                {summary ? <p className="text-sm font-medium text-slate-800">{summary}</p> : null}
                {d.details.steps.length ? (
                  <ul className="ml-4 list-disc space-y-0.5 text-sm text-slate-700">
                    {d.details.steps.slice(0, expanded === d.id ? 40 : 3).map((st, i) => (
                      <li key={i} className={expanded === d.id ? undefined : "line-clamp-1"}>{st}</li>
                    ))}
                  </ul>
                ) : null}
                {d.details.cues.length ? (
                  <ul className="flex flex-wrap gap-1">
                    {d.details.cues.map((c, i) => (
                      <li key={i} className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-white">
                        {c}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {d.details.diagram || d.details.imageId ? (
                  <div className="flex flex-wrap items-start gap-2">
                    {d.details.diagram ? <pre className="max-h-32 overflow-auto rounded bg-slate-50 px-2 py-1 font-mono text-[11px] leading-tight text-slate-800">{d.details.diagram}</pre> : null}
                    {d.details.imageId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(d.details.imageId)} alt={`Diagram: ${d.title}`} className="h-24 max-w-[10rem] rounded border border-slate-200 object-contain" loading="lazy" />
                    ) : null}
                  </div>
                ) : null}
                <div className="mt-auto flex items-center gap-2 pt-1">
                  {d.details.steps.length > 3 || d.coachNotes ? (
                    <button type="button" className="text-xs font-semibold text-gl-blue underline" onClick={() => setExpanded(expanded === d.id ? null : d.id)} aria-expanded={expanded === d.id}>
                      {expanded === d.id ? "Less" : "More"}
                    </button>
                  ) : null}
                  {expanded === d.id && d.coachNotes ? <p className="rounded border border-dashed border-slate-400 bg-slate-50 px-2 py-1 text-xs">🔒 {d.coachNotes}</p> : null}
                  <span className="ml-auto text-[11px] text-slate-400">v{d.version}{d.externalRef ? ` · ${d.externalRef}` : ""}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {editing ? <DrillForm drill={editing.drill} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /> : null}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return (
    <select aria-label={label} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}: any</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

function DrillForm({ drill, onClose, onSaved }: { drill: DrillRow | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Draft>(drill ? toDraft(drill) : blankDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setDetails = (patch: Partial<DrillDetails>) => setD((x) => ({ ...x, details: { ...x.details, ...patch } }));

  async function save() {
    setBusy(true);
    setError(null);
    const payload = { ...d, details: { ...d.details, links: d.details.links.filter((l) => l.url.trim()) } };
    try {
      if (drill) await api(`/api/drills/${drill.id}`, { method: "PUT", body: { baseVersion: drill.version, drill: payload } });
      else await api("/api/drills", { body: { drill: payload } });
      toast({ message: drill ? `Saved “${d.title}” (scheduled practices keep their own copies).` : `Added “${d.title}” to the library.`, tone: "success" });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? (e.isConflict ? "Another coach edited this drill since you opened it. Close and reopen to see their version (copy your changes first)." : e.message) : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={drill ? `Edit drill: ${drill.title}` : "New library drill"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy || !d.title.trim()}>
            {busy ? "Saving…" : "Save drill"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
          <TextField label="Drill name" value={d.title} onChange={(v) => setD({ ...d, title: v })} placeholder="e.g. Feint 4 – disengage – finish 3" />
          <SelectField label="Block type" value={d.category} onChange={(v) => setD({ ...d, category: v })} options={BLOCK_CATEGORIES.map((c) => ({ value: c, label: BLOCK_CATEGORY_LABEL[c] }))} />
        </div>
        <fieldset className="rounded-md border border-slate-200 px-2 py-1.5">
          <legend className="px-1 text-xs font-semibold text-slate-700">Weapon (none checked = everyone)</legend>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            {WEAPONS.map((w) => (
              <label key={w} className="flex items-center gap-1.5">
                <input type="checkbox" checked={d.weapons.includes(w)} onChange={(e) => setD({ ...d, weapons: e.target.checked ? [...d.weapons, w] : d.weapons.filter((x) => x !== w) })} />
                {WEAPON_LABEL[w]}
              </label>
            ))}
            <span className="ml-auto w-36">
              <NumberField label="Typical minutes" value={d.durationMin} min={1} max={600} onChange={(v) => setD({ ...d, durationMin: v })} />
            </span>
          </div>
        </fieldset>
        <DrillEssentials value={d.details} onChange={setDetails} lanes={d.weapons.length ? d.weapons : "shared"} title={d.title} category={d.category} />
        <DrillMoreDetails value={d.details} onChange={setDetails} />
        <details className="rounded-md border border-slate-200 bg-white px-2 py-1">
          <summary className="py-1 text-sm font-semibold text-gl-blue">Library filing: level, skills, tags, coach-only notes</summary>
          <div className="space-y-2 pb-2 pt-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <SelectField label="Level" value={d.level} onChange={(v) => setD({ ...d, level: v })} options={DRILL_LEVELS.map((l) => ({ value: l, label: DRILL_LEVEL_LABEL[l] }))} />
              <CommaField label="Skills" value={d.skills} onChange={(v) => setD({ ...d, skills: v })} placeholder={SUGGESTED_SKILLS.slice(0, 3).join(", ")} className="col-span-1 sm:col-span-3" />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <CommaField label="Equipment" value={d.equipment} onChange={(v) => setD({ ...d, equipment: v, details: { ...d.details, equipment: v } })} />
              <CommaField label="Tags" value={d.tags} onChange={(v) => setD({ ...d, tags: v })} />
            </div>
            <TextArea label="Coach-only notes" priv rows={2} value={d.coachNotes} onChange={(v) => setD({ ...d, coachNotes: v })} placeholder="Copied into a practice's private notes only if you choose to." />
          </div>
        </details>
      </div>
    </Modal>
  );
}
