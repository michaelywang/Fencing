"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Notice, cx } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { formatTimestamp } from "@/lib/dates";
import { CLASS_YEARS, CLASS_YEAR_LABEL, fencerInputSchema, type ClassYear } from "@/lib/hub/roster";
import { TEAMS, TEAM_LABEL, type Team } from "@/lib/hub/results";
import { LANE_CLASSES, WEAPONS, WEAPON_LABEL, type Weapon } from "@/lib/weapons";
import type { CoachFencer, CoachRoster, ImportMode, RosterImportPlan } from "@/server/services/roster";
import { Modal, useCoach, useToast } from "./CoachContext";
import { CoachPageHeader, ConflictNotice, Field, errorsByPath, fieldClass, focusFirstError, messageOf } from "./hubForm";

const ACTION = { add: { label: "Add", cls: "bg-emerald-100 text-emerald-900" }, update: { label: "Update", cls: "bg-sky-100 text-sky-900" }, same: { label: "No change", cls: "bg-slate-100 text-slate-800" }, skip: { label: "Problem", cls: "bg-red-100 text-red-900" } } as const;

export function RosterPage({ seasons, seasonId, roster }: { seasons: Array<{ id: string; name: string }>; seasonId: string; roster: CoachRoster }) {
  const { settings } = useCoach();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<CoachFencer | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = Boolean(roster.publishedAt);

  async function setPublished(published: boolean) {
    setBusy(true);
    try {
      await api("/api/roster/publish", { body: { seasonId, published, baseVersion: roster.version } });
      toast({ tone: "success", message: published ? "The roster is on the public site." : "The roster is private again." });
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
    } finally {
      setBusy(false);
      router.refresh();
    }
  }
  async function remove(f: CoachFencer) {
    if (!window.confirm(`Remove ${f.name} from the roster?`)) return;
    try {
      await api(`/api/roster/${f.id}`, { method: "DELETE", body: { baseVersion: f.version } });
    } catch (e) {
      toast({ tone: "error", message: messageOf(e) });
    }
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <CoachPageHeader title="Roster">Name, class year, weapon and team. Nothing else is stored.</CoachPageHeader>
      {seasons.length > 1 ? (
        <Field label="Season">
          {(p) => (
            <select {...p} className={cx(fieldClass, "max-w-sm")} value={seasonId} onChange={(e) => router.push(`/coach/roster?season=${e.target.value}`)}>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}

      <div className={cx("flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3", live ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50")} data-testid="roster-status">
        <div>
          <p className="text-base font-bold text-slate-900">{live ? "Published" : "Private"}</p>
          <p className="text-sm text-slate-800">{live ? `Families can see it since ${formatTimestamp(roster.publishedAt!, settings.timezone)}. Changes show right away.` : "Only signed-in coaches can see it."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {live || roster.fencers.length ? (
            <Link href={`/roster${live ? `?season=${seasonId}` : ""}`} target="_blank" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-gl-blue underline">
              {live ? "View ↗" : "Preview ↗"}
            </Link>
          ) : null}
          {live ? (
            <Button disabled={busy} onClick={() => void setPublished(false)}>
              Unpublish
            </Button>
          ) : (
            <Button variant="publish" disabled={busy || !roster.fencers.length} onClick={() => void setPublished(true)}>
              Publish roster
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setEditing("new")}>
          Add a fencer
        </Button>
        <Button onClick={() => setImporting(true)}>Upload or paste a list</Button>
        {roster.fencers.length ? (
          <a href={`/api/roster?season=${seasonId}&format=csv`} download className="inline-flex min-h-10 items-center rounded-md border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Download CSV
          </a>
        ) : null}
      </div>

      {roster.fencers.length === 0 ? <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-base text-slate-700">No fencers yet. Upload a list, or add them one at a time.</p> : null}
      {TEAMS.map((team) => {
        const list = roster.fencers.filter((f) => f.team === team);
        if (!list.length) return null;
        return (
          <section key={team} aria-labelledby={`${team}-h`} className="space-y-2">
            <h2 id={`${team}-h`} className="text-lg font-bold text-slate-900">
              {TEAM_LABEL[team]} ({list.length})
            </h2>
            <Card as="div">
              <ul className="divide-y divide-slate-200">
                {list.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5" data-testid="roster-row">
                    <div className="min-w-0 flex-1 basis-44">
                      <p className="break-words text-base font-semibold text-slate-900">{f.name}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-sm text-slate-700">
                        {f.year ? CLASS_YEAR_LABEL[f.year] : "No year"}
                        {f.weapons.map((w) => (
                          <span key={w} className={cx("rounded px-1.5 py-0.5 text-xs font-bold", LANE_CLASSES[w].solid)}>
                            {WEAPON_LABEL[w]}
                          </span>
                        ))}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" aria-label={`Edit ${f.name}`} onClick={() => setEditing(f)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="danger" aria-label={`Remove ${f.name}`} onClick={() => void remove(f)}>
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add a fencer" : "Edit fencer"}>
        {editing ? <FencerForm key={editing === "new" ? "new" : `${editing.id}-${editing.version}`} fencer={editing === "new" ? null : editing} seasonId={seasonId} onDone={() => { setEditing(null); router.refresh(); }} onReload={(f) => { router.refresh(); setEditing(f); }} /> : null}
      </Modal>
      <Modal wide open={importing} onClose={() => setImporting(false)} title="Upload or paste a list">
        {importing ? <ImportForm seasonId={seasonId} hasRoster={roster.fencers.length > 0} onDone={() => { setImporting(false); router.refresh(); }} /> : null}
      </Modal>
    </div>
  );
}

function FencerForm({ fencer, seasonId, onDone, onReload }: { fencer: CoachFencer | null; seasonId: string; onDone: () => void; onReload: (f: CoachFencer | null) => void }) {
  const [name, setName] = useState(fencer?.name ?? "");
  const [year, setYear] = useState<ClassYear | "">(fencer?.year ?? "");
  const [weapons, setWeapons] = useState<Weapon[]>(fencer?.weapons ?? []);
  const [team, setTeam] = useState<Team | "">(fencer?.team ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ message: string; latest: CoachFencer | null } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const input = { name, year: year || null, weapons, team };
    const r = fencerInputSchema.safeParse(input);
    if (!r.success) {
      setErrors(errorsByPath(r.error));
      focusFirstError();
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      if (fencer) await api(`/api/roster/${fencer.id}`, { method: "PUT", body: { baseVersion: fencer.version, fencer: input } });
      else await api("/api/roster", { body: { seasonId, fencer: input } });
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.isConflict) setConflict({ message: e.message, latest: (e.details as { fencer?: CoachFencer } | null)?.fencer ?? null });
      else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {conflict ? <ConflictNotice message={conflict.message} onReload={() => onReload(conflict.latest)} /> : null}
      <Field label="Name" error={errors.name}>
        {(p) => <input {...p} className={fieldClass} maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="Class year">
        {(p) => (
          <select {...p} className={fieldClass} value={year} onChange={(e) => setYear(e.target.value as ClassYear | "")}>
            <option value="">Leave blank</option>
            {CLASS_YEARS.map((y) => (
              <option key={y} value={y}>
                {CLASS_YEAR_LABEL[y]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">Weapon</legend>
        <div className="flex flex-wrap gap-x-5">
          {WEAPONS.map((w) => (
            <label key={w} className="flex min-h-11 items-center gap-2 text-base">
              <input type="checkbox" className="h-5 w-5" checked={weapons.includes(w)} onChange={(e) => setWeapons(e.target.checked ? [...weapons, w] : weapons.filter((x) => x !== w))} />
              {WEAPON_LABEL[w]}
            </label>
          ))}
        </div>
        {errors.weapons ? <p className="text-sm font-semibold text-red-800">{errors.weapons}</p> : null}
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">Team</legend>
        <div className="flex flex-wrap gap-x-5">
          {TEAMS.map((t) => (
            <label key={t} className="flex min-h-11 items-center gap-2 text-base">
              <input type="radio" name="team" className="h-5 w-5" checked={team === t} onChange={() => setTeam(t)} />
              {TEAM_LABEL[t]}
            </label>
          ))}
        </div>
        {errors.team ? <p className="text-sm font-semibold text-red-800">{errors.team}</p> : null}
      </fieldset>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

function ImportForm({ seasonId, hasRoster, onDone }: { seasonId: string; hasRoster: boolean; onDone: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ImportMode>("merge");
  const [plan, setPlan] = useState<RosterImportPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(dryRun: boolean, nextMode = mode) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ plan: RosterImportPlan; saved: boolean }>("/api/roster/import", { body: { seasonId, text, mode: nextMode, dryRun, baseVersion: plan?.baseVersion } });
      if (r.saved) {
        const c = r.plan.counts;
        toast({ tone: "success", message: `Roster saved: ${c.add} added, ${c.update} updated${c.remove ? `, ${c.remove} removed` : ""}.` });
        onDone();
      } else setPlan(r.plan);
    } catch (e) {
      setError(messageOf(e));
      if (e instanceof ApiError && e.isConflict) setPlan(null);
    } finally {
      setBusy(false);
    }
  }

  if (!plan) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-800">
          Columns: <strong>name, year, weapon, team</strong>. Other columns are ignored and never stored. Year may be blank. For two weapons, write “foil/epee”.
        </p>
        <Field label="Choose a CSV file">
          {(p) => (
            <input
              {...p}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:font-semibold"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void f.text().then(setText);
              }}
            />
          )}
        </Field>
        <Field label="Or paste from a spreadsheet">
          {(p) => <textarea {...p} rows={8} className={cx(fieldClass, "font-mono")} placeholder={"name, year, weapon, team\nTest Fencer One, Sr, epee, girls"} value={text} onChange={(e) => setText(e.target.value)} />}
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button variant="primary" disabled={busy || !text.trim()} onClick={() => void send(true)}>
          {busy ? "Checking…" : "Check the list"}
        </Button>
      </div>
    );
  }

  const { counts } = plan;
  return (
    <div className="space-y-4" data-testid="roster-import-preview">
      {hasRoster ? (
        <fieldset className="space-y-1">
          <legend className="text-sm font-semibold text-slate-900">What should happen to the current roster?</legend>
          {(["merge", "replace"] as const).map((m) => (
            <label key={m} className="flex min-h-11 items-center gap-3 text-base">
              <input type="radio" name="mode" className="h-5 w-5" checked={mode === m} disabled={busy} onChange={() => { setMode(m); void send(true, m); }} />
              {m === "merge" ? "Add and update" : "Replace this season's roster"}
            </label>
          ))}
        </fieldset>
      ) : null}
      <p className="text-base font-semibold text-slate-900">
        {counts.add} to add, {counts.update} to update, {counts.same} unchanged
        {counts.skip ? `, ${counts.skip} with problems` : ""}
        {counts.remove ? `, ${counts.remove} to remove` : ""}
      </p>
      {plan.ignoredColumns.length ? <p className="text-sm text-slate-700">Ignored columns: {plan.ignoredColumns.join(", ")}</p> : null}
      {counts.skip ? <Notice tone="warn">Rows marked “Problem” won&apos;t be saved. Fix them in the list and check it again, or add those fencers by hand.</Notice> : null}
      {plan.removed.length ? (
        <Notice tone="warn">
          Will be removed: {plan.removed.map((r) => r.name).join(", ")}
        </Notice>
      ) : null}
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
        {plan.rows.map((r) => (
          <li key={r.row} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2 text-sm">
            <span className={cx("rounded px-1.5 py-0.5 text-xs font-bold", ACTION[r.action].cls)}>{ACTION[r.action].label}</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-slate-900">{r.name || `Row ${r.row}`}</span>{" "}
              <span className="text-slate-700">
                {[r.year ? CLASS_YEAR_LABEL[r.year] : "no year", r.weapons.map((w) => WEAPON_LABEL[w]).join(" and "), r.team ? TEAM_LABEL[r.team] : ""].filter(Boolean).join(" · ")}
              </span>
              {[...r.errors.map((x) => [x, "text-red-800"]), ...r.warnings.map((x) => [x, "text-amber-900"])].map(([x, cls]) => (
                <span key={x} className={cx("block font-semibold", cls)}>
                  {x}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy || (!counts.add && !counts.update && !counts.remove)} onClick={() => void send(false)}>
          {busy ? "Working…" : mode === "replace" && hasRoster ? "Replace the roster" : "Save to the roster"}
        </Button>
        <Button disabled={busy} onClick={() => setPlan(null)}>
          Change the list
        </Button>
      </div>
    </div>
  );
}
