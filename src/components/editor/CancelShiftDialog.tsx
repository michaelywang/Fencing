"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { addDays, formatClockRange, formatDateMedium } from "@/lib/dates";
import { shiftSteps, type PlanBrief, type ShiftDay, type ShiftPreview, type ShiftResult } from "@/lib/shift";
import type { EventRecord } from "@/lib/view";
import { Modal } from "@/components/coach/CoachContext";
import { useCurriculum } from "@/components/CurriculumContext";
import { Button, Notice, cx, inputClass } from "@/components/ui";

type Mode = "shift" | "keep";
type PublishMode = "all" | "cancel" | "none";

const shortDay = (d: string) => formatDateMedium(d);

/**
 * Cancel a practice and decide what happens to the plans that follow:
 * move them forward one practice each (one plan drops out) or leave them.
 * Shows the week-by-week before/after for both choices before anything changes.
 */
/** The editor could not save the latest edits before the preview. */
class UnsavedEdits extends Error {}

export function CancelShiftDialog({
  record,
  onClose,
  onDone,
  beforeLoad,
}: {
  record: EventRecord;
  onClose: () => void;
  onDone: (event: EventRecord, result: ShiftResult) => void;
  beforeLoad: () => Promise<boolean>;
}) {
  const [preview, setPreview] = useState<ShiftPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState(record.cancelReason);
  const [mode, setMode] = useState<Mode>("shift");
  const [until, setUntil] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  const [drop, setDrop] = useState<string | null>(null);
  const [publish, setPublish] = useState<PublishMode>(record.live.present ? "all" : "none");
  const [opId] = useState(() => crypto.randomUUID());

  /**
   * Fetches the preview and stores it (state is only set in promise callbacks,
   * so the first load can start from an effect). `loading` must already be true.
   */
  const fetchPreview = useCallback(
    (u: string | null) =>
      beforeLoad()
        .then((saved) => {
          if (!saved) throw new UnsavedEdits();
          return api<{ preview: ShiftPreview }>(`/api/events/${record.id}/shift-preview`, { body: { until: u } });
        })
        .then((r) => {
          setPreview(r.preview);
          setUntil(r.preview.until);
        })
        .catch((e: unknown) =>
          setError(
            e instanceof UnsavedEdits
              ? "Your latest edits to this practice aren't saved yet. Close this, fix the save problem, then try again."
              : e instanceof ApiError
                ? e.message
                : "Could not load the following practices.",
          ),
        )
        .finally(() => setLoading(false)),
    [beforeLoad, record.id],
  );
  const load = useCallback(
    async (u: string | null) => {
      setLoading(true);
      setError(null);
      await fetchPreview(u);
    },
    [fetchPreview],
  );

  useEffect(() => {
    void fetchPreview(null); // `loading` starts as true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kept = useCallback((d: ShiftDay) => d.logged || (overrides.has(d.rowId) ? overrides.get(d.rowId)! : d.kept), [overrides]);
  const chain = useMemo(() => (preview ? [preview.canceled.rowId, ...preview.days.filter((d) => !kept(d)).map((d) => d.rowId)] : []), [preview, kept]);
  const canShift = chain.length > 1;
  const effectiveMode: Mode = canShift ? mode : "keep";
  const dropId = drop && chain.includes(drop) && drop !== chain[0] ? drop : chain[chain.length - 1];
  const dropIdx = effectiveMode === "shift" ? chain.indexOf(dropId) : 0;
  const steps = useMemo(() => shiftSteps(chain, dropIdx), [chain, dropIdx]);
  const stepFor = useMemo(() => new Map(steps.map((s) => [s.rowId, s])), [steps]);

  const allDays = preview ? [preview.canceled, ...preview.days] : [];
  const dayById = new Map(allDays.map((d) => [d.rowId, d]));
  const touched = effectiveMode === "shift" ? steps.map((s) => dayById.get(s.rowId)!).filter(Boolean) : preview ? [preview.canceled] : [];
  const anyLive = touched.some((d) => d.live);
  const publishMode: PublishMode = !anyLive ? "none" : effectiveMode === "keep" && publish === "all" ? "cancel" : publish;
  const changedOthers = effectiveMode === "shift" ? touched.filter((d) => d.live && d.publication === "changed") : [];

  async function confirm() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const versions = Object.fromEntries(allDays.map((d) => [d.rowId, d.version]));
      const r = await api<{ result: ShiftResult; event: EventRecord }>(`/api/events/${record.id}/cancel-shift`, {
        body: {
          reason,
          drop: effectiveMode === "shift" ? dropId : null,
          until,
          keep: preview.days.filter(kept).map((d) => d.rowId),
          expectChain: effectiveMode === "shift" ? chain : null,
          versions,
          publish: publishMode,
          operationId: opId,
        },
      });
      onDone(r.event, r.result);
    } catch (e) {
      if (e instanceof ApiError && (e.code === "shift_stale" || e.isConflict)) {
        setError(e.message || "The schedule changed. The list below has been refreshed — check it and try again.");
        void load(until);
      } else setError(e instanceof ApiError ? e.message : "Could not cancel the practice.");
    } finally {
      setBusy(false);
    }
  }

  const title = `Cancel ${formatDateMedium(record.date)} practice?`;
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={title}
      footer={
        <>
          <Button onClick={onClose}>Back</Button>
          <Button variant="danger" disabled={busy || loading || !preview} onClick={confirm} data-testid="confirm-cancel-shift">
            {busy ? "Working…" : effectiveMode === "shift" ? `Cancel and move ${steps.length - 1} plan${steps.length === 2 ? "" : "s"}` : "Cancel practice"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm" data-testid="cancel-shift-dialog">
        <label className="block">
          <span className="mb-0.5 block text-xs font-semibold text-slate-700">Reason (shown to students)</span>
          <input className={inputClass} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Snow day — school closed" />
        </label>

        {error ? <Notice tone="error">{error}</Notice> : null}
        {loading && !preview ? <p className="text-slate-500">Looking at the practices that follow…</p> : null}

        {preview ? (
          <>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">What happens to this day&apos;s plan?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <ChoiceCard
                  name="shift-mode"
                  checked={effectiveMode === "shift"}
                  disabled={!canShift}
                  onChange={() => setMode("shift")}
                  title="Move plans forward"
                  body={
                    canShift
                      ? `This plan runs at the next practice; each following plan moves one practice later${preview.nextCompetition ? ` until ${preview.nextCompetition.title}` : ""}. One plan drops out.`
                      : "No practices to move into before the end date. Pick a later end date below to allow it."
                  }
                />
                <ChoiceCard name="shift-mode" checked={effectiveMode === "keep"} onChange={() => setMode("keep")} title="Don't move anything" body="Only this day is canceled. Its plan stays attached to it (not run)." />
              </div>
            </fieldset>

            <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
              <label className="block">
                <span className="mb-0.5 block text-xs font-semibold text-slate-700">Look at practices through</span>
                <input
                  type="date"
                  className={cx(inputClass, "w-44")}
                  value={until ?? ""}
                  min={addDays(record.date, 1)}
                  max={preview.maxUntil}
                  onChange={(e) => {
                    setUntil(e.target.value);
                    if (e.target.value) void load(e.target.value);
                  }}
                />
              </label>
              <p className="pb-2 text-xs text-slate-500">
                {preview.nextCompetition
                  ? `Default: the day before ${preview.nextCompetition.title} (${formatDateMedium(preview.nextCompetition.date)}).`
                  : "No competition ahead — default is two weeks."}
                {until !== preview.defaultUntil ? (
                  <button type="button" className="ml-1 font-semibold text-slate-700 underline" onClick={() => void load(preview.defaultUntil)}>
                    Reset
                  </button>
                ) : null}
              </p>
            </div>

            <ComparisonTable preview={preview} mode={effectiveMode} stepFor={stepFor} kept={kept} dropId={effectiveMode === "shift" ? dropId : null} setKept={(id, v) => setOverrides((m) => new Map(m).set(id, v))} />
            {preview.truncated ? <p className="text-xs text-amber-800">Only the first 20 practices are shown. Pick an earlier end date to include fewer.</p> : null}

            {effectiveMode === "shift" && chain.length > 2 ? (
              <fieldset className="space-y-1.5" data-testid="drop-choice">
                <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">One plan has to drop out — which one?</legend>
                {chain.slice(1).map((id) => {
                  const d = dayById.get(id)!;
                  return (
                    <label key={id} className={cx("flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-1.5", dropId === id ? "border-rose-300 bg-rose-50" : "border-slate-200 hover:bg-slate-50")}>
                      <input type="radio" name="drop" className="mt-1" checked={dropId === id} onChange={() => setDrop(id)} />
                      <span className="min-w-0">
                        <span className="font-semibold text-slate-900">{d.plan.title}</span>
                        <span className="text-slate-500"> · planned for {shortDay(d.date)}</span>
                        <ThemeLine plan={d.plan} />
                      </span>
                    </label>
                  );
                })}
                <p className="text-xs text-slate-500">Plans before the one you drop move forward; plans after it stay put. The dropped plan stays in that day&apos;s History.</p>
              </fieldset>
            ) : null}

            {anyLive ? (
              <fieldset className="space-y-1.5">
                <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Students</legend>
                {effectiveMode === "shift" ? (
                  <Radio name="pub" checked={publishMode === "all"} onChange={() => setPublish("all")} label="Publish now: the cancellation and the moved plans" hint="Only days students can already see are updated; draft days stay private." />
                ) : null}
                <Radio name="pub" checked={publishMode === "cancel"} onChange={() => setPublish("cancel")} label="Publish only the cancellation now" hint="Students see “canceled” and your reason. Other unpublished edits stay private." />
                <Radio name="pub" checked={publishMode === "none"} onChange={() => setPublish("none")} label="Keep it private for now" hint="Publish later from the week view or the Publish page." />
                {publishMode === "all" && changedOthers.length ? (
                  <p className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">
                    Also publishes other unpublished edits on {changedOthers.map((d) => shortDay(d.date)).join(", ")}.
                  </p>
                ) : null}
              </fieldset>
            ) : (
              <p className="text-xs text-slate-500">These practices are drafts, so students don&apos;t see them either way.</p>
            )}
          </>
        ) : null}
      </div>
    </Modal>
  );
}

function ChoiceCard({ name, checked, disabled, onChange, title, body }: { name: string; checked: boolean; disabled?: boolean; onChange: () => void; title: string; body: string }) {
  return (
    <label className={cx("flex cursor-pointer items-start gap-2 rounded-lg border p-2.5", checked ? "border-slate-800 bg-slate-50 ring-1 ring-slate-800" : "border-slate-200", disabled && "cursor-not-allowed opacity-60")}>
      <input type="radio" name={name} className="mt-1" checked={checked} disabled={disabled} onChange={onChange} />
      <span>
        <span className="block font-semibold text-slate-900">{title}</span>
        <span className="block text-xs text-slate-600">{body}</span>
      </span>
    </label>
  );
}

function Radio({ name, checked, onChange, label, hint }: { name: string; checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2">
      <input type="radio" name={name} className="mt-1" checked={checked} onChange={onChange} />
      <span>
        <span className="block text-slate-800">{label}</span>
        {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
      </span>
    </label>
  );
}

function ThemeLine({ plan }: { plan: PlanBrief }) {
  const { idx } = useCurriculum();
  const shown = plan.themes.map((t) => ({ ...t, theme: idx.theme(t.themeId) })).filter((t) => t.theme);
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
      <span>
        {plan.drills} drill{plan.drills === 1 ? "" : "s"}
        {plan.minutes ? ` · ${plan.minutes} min` : ""}
      </span>
      {shown.slice(0, 4).map((t) => (
        <span key={t.themeId} className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-[2px]" style={{ background: t.theme!.color }} aria-hidden />
          {t.theme!.name} ×{t.count}
        </span>
      ))}
    </span>
  );
}

function PlanCell({ plan, from, warn }: { plan: PlanBrief | null; from?: string | null; warn?: string | null }) {
  if (!plan) return <span className="text-slate-400">—</span>;
  return (
    <span className="block min-w-0">
      <span className="block font-semibold leading-snug text-slate-900">{plan.title}</span>
      {from ? <span className="block text-xs font-semibold text-indigo-700">↪ moved from {shortDay(from)}</span> : null}
      <ThemeLine plan={plan} />
      {warn ? <span className="mt-0.5 block text-xs font-semibold text-amber-800">{warn}</span> : null}
    </span>
  );
}

function ComparisonTable({
  preview,
  mode,
  stepFor,
  kept,
  dropId,
  setKept,
}: {
  preview: ShiftPreview;
  mode: Mode;
  stepFor: Map<string, { rowId: string; from: string | null }>;
  kept: (d: ShiftDay) => boolean;
  dropId: string | null;
  setKept: (id: string, v: boolean) => void;
}) {
  const all = [preview.canceled, ...preview.days];
  const byId = new Map(all.map((d) => [d.rowId, d]));
  const dropped = dropId ? byId.get(dropId) : null;
  const firstTo = [...stepFor.values()].find((s) => s.from === preview.canceled.rowId)?.rowId;
  const firstToDate = firstTo ? byId.get(firstTo)?.date : null;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200" data-testid="shift-comparison">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-2.5 py-1.5 font-semibold">Day</th>
            <th className="px-2.5 py-1.5 font-semibold">Now</th>
            <th className="px-2.5 py-1.5 font-semibold">{mode === "shift" ? "After moving plans" : "After canceling"}</th>
          </tr>
        </thead>
        <tbody>
          {all.map((d, i) => {
            const isCanceled = i === 0;
            const step = stepFor.get(d.rowId);
            const after = isCanceled ? null : step ? (step.from ? byId.get(step.from)!.plan : null) : d.plan;
            const k = !isCanceled && kept(d);
            const tooLong = after && d.dayMinutes && after.minutes > d.dayMinutes + 5 ? `Plan runs ${after.minutes} min; this day is ${d.dayMinutes} min.` : null;
            const weekBreak = i > 0 && (new Date(d.date + "T00:00:00Z").getUTCDay() + 6) % 7 < (new Date(all[i - 1].date + "T00:00:00Z").getUTCDay() + 6) % 7;
            return (
              <tr key={d.rowId} className={cx("border-t align-top", weekBreak ? "border-t-2 border-slate-300" : "border-slate-100", isCanceled && "bg-rose-50/60")}>
                <td className="w-40 px-2.5 py-2">
                  <span className="block font-semibold text-slate-900">{shortDay(d.date)}</span>
                  {d.startTime ? <span className="block text-xs text-slate-500">{formatClockRange(d.startTime, d.endTime)}</span> : null}
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {!d.live ? <Tag tone="slate">draft</Tag> : null}
                  </span>
                  {!isCanceled ? (
                    <label className={cx("mt-1 flex items-center gap-1 whitespace-nowrap text-xs", d.logged ? "text-slate-400" : "text-slate-700")}>
                      <input type="checkbox" checked={k} disabled={d.logged} onChange={(e) => setKept(d.rowId, e.target.checked)} />
                      Keep in place
                    </label>
                  ) : null}
                  {!isCanceled && (d.anchor || d.suggested || d.logged) ? (
                    <span className="block text-[11px] text-slate-500">{d.logged ? "Already logged" : d.anchor ? "📌 Anchor day" : "Looks like a pre-meet day"}</span>
                  ) : null}
                </td>
                <td className="px-2.5 py-2">
                  <PlanCell plan={d.plan} />
                </td>
                <td className="px-2.5 py-2">
                  {isCanceled ? (
                    <span className="block">
                      <span className="inline-block rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold uppercase text-white">Canceled</span>
                      <span className="mt-0.5 block text-xs text-slate-600">{mode === "shift" && firstToDate ? `Plan moves to ${shortDay(firstToDate)}` : "Plan stays here (not run)"}</span>
                    </span>
                  ) : k ? (
                    <span className="text-xs text-slate-500">Stays as planned</span>
                  ) : step ? (
                    <PlanCell plan={after} from={step.from ? byId.get(step.from)!.date : null} warn={tooLong} />
                  ) : (
                    <span className="text-xs text-slate-500">No change</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {mode === "shift" && dropped ? (
        <p className="border-t border-slate-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-900" data-testid="dropped-plan">
          <strong>Drops out:</strong> “{dropped.plan.title}” (was {shortDay(dropped.date)}) — {dropped.plan.drills} drill{dropped.plan.drills === 1 ? "" : "s"}.
        </p>
      ) : null}
    </div>
  );
}

function Tag({ children, tone }: { children: React.ReactNode; tone: "slate" }) {
  return <span className={cx("rounded px-1 py-0 text-[10px] font-semibold uppercase", tone === "slate" && "bg-slate-100 text-slate-600")}>{children}</span>;
}
