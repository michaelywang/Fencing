"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { isBreakPhase } from "@/lib/phases";
import { formatDateMedium } from "@/lib/dates";
import { Button, Notice, cx, inputClass } from "@/components/ui";
import { phaseClass } from "@/components/calendar/phases";
import { useCoach, useToast } from "./CoachContext";

interface Phase {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  focus: string;
  color: string;
  kind?: string | null;
}
interface Season {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  notes: string;
  isDemo: boolean;
  publicVisible: boolean;
  phases: Phase[];
}

/**
 * Create/edit seasons (shared workspaces) and the SELECTED TRACK's breaks.
 * Breaks are plan-specific and private until published from the track.
 */
export function SeasonManager({ seasons, trackId, trackName, trackSeasonId, publishedPhases }: { seasons: Season[]; trackId: string | null; trackName: string | null; trackSeasonId: string | null; publishedPhases: number }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useCoach();
  const [error, setError] = useState<string | null>(null);
  const [newSeason, setNewSeason] = useState({ name: "", startDate: "", endDate: "" });

  async function call(fn: () => Promise<unknown>, ok: string) {
    setError(null);
    try {
      await fn();
      toast({ message: ok, tone: "success" });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {seasons.map((s) => (
        <SeasonCard
          key={s.id}
          season={s}
          call={call}
          canDelete={user.role === "admin"}
          track={s.id === trackSeasonId && trackId ? { id: trackId, name: trackName ?? "" } : null}
          publishedPhases={s.id === trackSeasonId ? publishedPhases : 0}
        />
      ))}
      <form
        className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-white p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void call(() => api("/api/seasons", { body: { ...newSeason, notes: "" } }), "Season created.").then(() => setNewSeason({ name: "", startDate: "", endDate: "" }));
        }}
      >
        <h2 className="text-sm font-bold text-slate-900">Add a season</h2>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
          <input aria-label="Season name" className={inputClass} placeholder="e.g. 2026–27 Season" value={newSeason.name} onChange={(e) => setNewSeason({ ...newSeason, name: e.target.value })} required />
          <input aria-label="Start date" type="date" className={inputClass} value={newSeason.startDate} onChange={(e) => setNewSeason({ ...newSeason, startDate: e.target.value })} required />
          <input aria-label="End date" type="date" className={inputClass} value={newSeason.endDate} onChange={(e) => setNewSeason({ ...newSeason, endDate: e.target.value })} required />
          <Button type="submit" variant="primary">
            Add season
          </Button>
        </div>
      </form>
    </div>
  );
}

function SeasonCard({
  season: s,
  call,
  canDelete,
  track,
  publishedPhases,
}: {
  season: Season;
  call: (fn: () => Promise<unknown>, ok: string) => Promise<void>;
  canDelete: boolean;
  track: { id: string; name: string } | null;
  publishedPhases: number;
}) {
  const [edit, setEdit] = useState({ name: s.name, startDate: s.startDate, endDate: s.endDate, notes: s.notes, publicVisible: s.publicVisible });
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <input aria-label="Season name" className={cx(inputClass, "font-semibold")} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
        <input aria-label="Start date" type="date" className={inputClass} value={edit.startDate} onChange={(e) => setEdit({ ...edit, startDate: e.target.value })} />
        <input aria-label="End date" type="date" className={inputClass} value={edit.endDate} onChange={(e) => setEdit({ ...edit, endDate: e.target.value })} />
        <div className="flex gap-1">
          <Button size="sm" onClick={() => call(() => api(`/api/seasons/${s.id}`, { method: "PUT", body: edit }), "Season saved.")}>
            Save
          </Button>
          {canDelete ? (
            <Button size="sm" variant="danger" onClick={() => window.confirm(`Delete the empty season “${s.name}” with its tracks, breaks and backups? (Seasons that still have events can't be deleted.)`) && call(() => api(`/api/seasons/${s.id}`, { method: "DELETE" }), "Season deleted.")}>
              Delete
            </Button>
          ) : null}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={edit.publicVisible} onChange={(e) => setEdit({ ...edit, publicVisible: e.target.checked })} /> Show this season (name, dates and published breaks) on the public Season page — save to apply
      </label>
      {!track ? (
        <p className="text-sm text-slate-600">Breaks are planned per track. Switch to one of this season&apos;s tracks to edit its breaks.</p>
      ) : (
        <BreaksEditor season={s} track={track} publishedPhases={publishedPhases} call={call} />
      )}
    </section>
  );
}

type Call = (fn: () => Promise<unknown>, ok: string) => Promise<void>;

/**
 * Breaks and closures (winter recess, holidays, facility closures) for the
 * selected track. They show as a band on every calendar. Older "focus"
 * phases are kept but hidden: curriculum themes replaced them.
 */
function BreaksEditor({ season: s, track, publishedPhases, call }: { season: Season; track: { id: string; name: string }; publishedPhases: number; call: Call }) {
  const blank = { name: "", startDate: s.startDate, endDate: s.startDate, focus: "", color: "slate", kind: "break" as const };
  const [draft, setDraft] = useState(blank);
  const breaks = s.phases.filter((p) => isBreakPhase(p));
  const legacy = s.phases.filter((p) => !isBreakPhase(p));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-slate-800">Breaks &amp; closures in {track.name}</h3>
        <span className="text-xs text-slate-600">
          Private until published · {publishedPhases} live now
        </span>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() =>
            window.confirm(`Replace the PUBLISHED breaks of “${s.name}” with ${track.name}'s ${breaks.length} break${breaks.length === 1 ? "" : "s"}? Events are not affected.`) &&
            call(() => api("/api/publish/phases", { body: { trackId: track.id, operationId: crypto.randomUUID() } }), "Breaks published.")
          }
        >
          Publish breaks
        </Button>
      </div>
      <p className="text-xs text-slate-600">Winter recess, holidays, facility closures. Each shows as a band on the week, month and season calendars.</p>
      {breaks.length ? (
        <ul className="space-y-2">
          {breaks.map((p) => (
            <BreakRow key={p.id} phase={p} seasonId={s.id} call={call} />
          ))}
        </ul>
      ) : (
        <p className="rounded-md bg-slate-50 p-2 text-sm text-slate-600">No breaks yet.</p>
      )}
      <form
        className="grid gap-2 rounded-md border border-dashed border-slate-300 p-2 sm:grid-cols-[1fr_auto_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void call(() => api("/api/phases", { body: { ...draft, seasonId: s.id, trackId: track.id } }), "Break added.").then(() => setDraft(blank));
        }}
      >
        <input aria-label="Break name" className={inputClass} placeholder="Add a break, e.g. Winter recess" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
        <input aria-label="Break start" type="date" className={inputClass} value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value, endDate: draft.endDate < e.target.value ? e.target.value : draft.endDate })} />
        <input aria-label="Break end" type="date" className={inputClass} value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} />
        <Button type="submit" size="sm" variant="primary">
          Add break
        </Button>
        <input aria-label="Break note" className={cx(inputClass, "sm:col-span-4")} placeholder="Optional note for students, e.g. “No practice — school closed”" value={draft.focus} onChange={(e) => setDraft({ ...draft, focus: e.target.value })} />
      </form>
      {legacy.length ? (
        <details className="rounded-md border border-slate-200 bg-slate-50 p-2 text-sm">
          <summary className="cursor-pointer text-slate-700">
            {legacy.length} older training phase{legacy.length === 1 ? " is" : "s are"} hidden — curriculum themes replaced them
          </summary>
          <p className="mt-2 text-xs text-slate-600">They no longer appear on any calendar or public page. Turn one into a break if it is really a closure, or move them to Trash.</p>
          <ul className="mt-2 space-y-1">
            {legacy.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-800">{p.name}</span>
                <span className="text-xs text-slate-600">
                  {formatDateMedium(p.startDate)} – {formatDateMedium(p.endDate)}
                </span>
                <span className="ml-auto flex gap-1">
                  <Button size="sm" onClick={() => call(() => api(`/api/phases/${p.id}`, { method: "PUT", body: { ...p, seasonId: s.id, kind: "break" } }), "Now shown as a break.")}>
                    Make it a break
                  </Button>
                  <Button size="sm" variant="danger" aria-label={`Move phase ${p.name} to Trash`} onClick={() => call(() => api(`/api/phases/${p.id}`, { method: "DELETE" }), "Moved to Trash.")}>
                    Trash
                  </Button>
                </span>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="danger"
            className="mt-2"
            onClick={() =>
              window.confirm(`Move all ${legacy.length} older phases of ${track.name} to Trash? Breaks stay. (You can restore them from Trash.)`) &&
              call(async () => {
                for (const p of legacy) await api(`/api/phases/${p.id}`, { method: "DELETE" });
              }, `${legacy.length} older phases moved to Trash.`)
            }
          >
            Move all {legacy.length} to Trash
          </Button>
        </details>
      ) : null}
    </div>
  );
}

function BreakRow({ phase: p, seasonId, call }: { phase: Phase; seasonId: string; call: Call }) {
  const [v, setV] = useState(p);
  const dirty = v.name !== p.name || v.startDate !== p.startDate || v.endDate !== p.endDate || v.focus !== p.focus;
  return (
    <li className={cx("grid gap-2 rounded-md border-l-4 p-2 sm:grid-cols-[1fr_auto_auto_auto]", phaseClass(p.color).soft)}>
      <input aria-label="Break name" className={inputClass} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <input aria-label="Break start" type="date" className={inputClass} value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} />
      <input aria-label="Break end" type="date" className={inputClass} value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
      <div className="flex gap-1">
        <Button size="sm" variant={dirty ? "primary" : "secondary"} disabled={!dirty} onClick={() => call(() => api(`/api/phases/${p.id}`, { method: "PUT", body: { ...v, seasonId, kind: "break" } }), "Break saved.")}>
          Save
        </Button>
        <Button size="sm" variant="danger" aria-label={`Delete break ${p.name}`} onClick={() => window.confirm(`Move “${p.name}” to Trash? (The published breaks don't change until you publish.)`) && call(() => api(`/api/phases/${p.id}`, { method: "DELETE" }), "Break moved to Trash.")}>
          ✕
        </Button>
      </div>
      <input aria-label="Break note" className={cx(inputClass, "sm:col-span-4")} placeholder="Optional note for students" value={v.focus} onChange={(e) => setV({ ...v, focus: e.target.value })} />
    </li>
  );
}
