"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ResultChips } from "@/components/hub/ResultLines";
import { Button, Card, Notice } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { formatDateMedium } from "@/lib/dates";
import type { HubLink } from "@/lib/hub/links";
import { TEAM_LABEL, resultInputSchema, resultWarnings, type Team } from "@/lib/hub/results";
import { homeAwayLabel } from "@/lib/practice";
import type { HomeAway } from "@/lib/constants";
import type { CoachResult, CoachResultEvent } from "@/server/services/results";
import { useToast } from "./CoachContext";
import { CoachPageHeader, ConflictNotice, Field, LinksEditor, errorsByPath, fieldClass, focusFirstError, messageOf, useUnsavedWarning } from "./hubForm";

export function ResultsPage({ events }: { events: CoachResultEvent[] }) {
  const missing = events.filter((e) => e.teams.some((t) => !e.results.some((r) => r.team === t)));
  const done = events.filter((e) => !missing.includes(e));
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <CoachPageHeader title="Results">Team scores only. Season records on the public Results page are worked out from these.</CoachPageHeader>
      <section className="space-y-2" aria-labelledby="need-heading" data-testid="results-needed">
        <h2 id="need-heading" className="text-lg font-bold text-slate-900">
          Needs a score{missing.length ? ` (${missing.length})` : ""}
        </h2>
        {missing.length === 0 ? <p className="rounded-lg border border-slate-200 bg-white px-4 py-4 text-base text-slate-700">Every past meet has its results.</p> : null}
        {missing.map((e) => (
          <EventResults key={e.id} event={e} />
        ))}
      </section>
      {done.length ? (
        <section className="space-y-2" aria-labelledby="done-heading">
          <h2 id="done-heading" className="text-lg font-bold text-slate-900">
            Entered
          </h2>
          {done.map((e) => (
            <EventResults key={e.id} event={e} />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function EventResults({ event }: { event: CoachResultEvent }) {
  const [open, setOpen] = useState<Team | null>(null);
  return (
    <Card as="article" className="space-y-3 p-4" data-testid="result-event">
      <div>
        <h3 className="text-lg font-bold leading-snug text-slate-900">
          <Link href={`/e/${event.id}`} target="_blank" className="hover:underline">
            {event.title || event.opponent}
          </Link>
        </h3>
        <p className="text-sm text-slate-700">
          {formatDateMedium(event.date)}
          {event.homeAway ? ` · ${homeAwayLabel(event.homeAway as HomeAway)}` : ""}
        </p>
      </div>
      {event.results.length ? <ResultChips results={event.results} /> : null}
      <div className="flex flex-wrap gap-2">
        {event.teams.map((t) => {
          const has = event.results.some((r) => r.team === t);
          return (
            <Button key={t} variant={has ? "secondary" : "primary"} aria-expanded={open === t} onClick={() => setOpen(open === t ? null : t)}>
              {has ? `Edit ${TEAM_LABEL[t].toLowerCase()}` : `Enter ${TEAM_LABEL[t].toLowerCase()} result`}
            </Button>
          );
        })}
      </div>
      {open ? <ResultForm key={`${open}-${event.results.find((r) => r.team === open)?.version ?? 0}`} event={event} team={open} onDone={() => setOpen(null)} /> : null}
    </Card>
  );
}

const NUMBERS = ["glScore", "oppScore", "saber", "foil", "epee", "place", "fieldSize"] as const;
type NumKey = (typeof NUMBERS)[number];

function ResultForm({ event, team, onDone }: { event: CoachResultEvent; team: Team; onDone: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const saved: CoachResult | undefined = event.results.find((r) => r.team === team);
  const [nums, setNums] = useState(() => Object.fromEntries(NUMBERS.map((k) => [k, saved?.[k]?.toString() ?? ""])) as Record<NumKey, string>);
  const [note, setNote] = useState(saved?.note ?? "");
  const [links, setLinks] = useState<HubLink[]>(saved?.links ?? []);
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useUnsavedWarning(touched);

  const n = (k: NumKey) => (nums[k].trim() === "" ? null : Number(nums[k]));
  const values = Object.fromEntries(NUMBERS.map((k) => [k, n(k)])) as Record<NumKey, number | null>;
  const warnings = resultWarnings(values);
  // A state team round is a tournament on the calendar but a dual meet on the strip, so either kind can use either form.
  const [dual, setDual] = useState(saved ? saved.glScore !== null : event.kind === "meet");
  const switchKind = () => {
    setNums({ ...nums, ...(dual ? { glScore: "", oppScore: "", saber: "", foil: "", epee: "" } : { place: "", fieldSize: "" }) });
    setDual(!dual);
    setTouched(true);
  };

  async function save() {
    const input = { ...values, note, links: links.filter((l) => l.label.trim() || l.url.trim()) };
    const r = resultInputSchema.safeParse(input);
    if (!r.success) {
      setErrors(errorsByPath(r.error));
      focusFirstError();
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      await api(`/api/results/${event.id}/${team}`, { method: "PUT", body: { baseVersion: saved?.version ?? 0, result: input } });
      toast({ tone: "success", message: `${TEAM_LABEL[team]} result saved.` });
      router.refresh();
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.isConflict) setConflict(e.message);
      else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!saved || !window.confirm(`Remove the ${TEAM_LABEL[team].toLowerCase()} result for ${event.title}?`)) return;
    try {
      await api(`/api/results/${event.id}/${team}`, { method: "DELETE", body: { baseVersion: saved.version } });
      router.refresh();
      onDone();
    } catch (e) {
      setError(messageOf(e));
    }
  }

  const num = (k: NumKey, label: string, hint?: string) => (
    <Field label={label} error={errors[k]} hint={hint}>
      {(p) => (
        <input
          {...p}
          className={fieldClass}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={nums[k]}
          onChange={(e) => {
            setNums({ ...nums, [k]: e.target.value.replace(/\D/g, "").slice(0, 3) });
            setTouched(true);
          }}
        />
      )}
    </Field>
  );
  const scores = (
    <>
      <div className="grid grid-cols-2 gap-3">
        {num("glScore", "GL score")}
        {num("oppScore", "Opponent score")}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm text-slate-700">Bouts GL won in each weapon, out of 9 (optional)</legend>
        <div className="grid grid-cols-3 gap-3">
          {num("saber", "Saber")}
          {num("foil", "Foil")}
          {num("epee", "Épée")}
        </div>
      </fieldset>
    </>
  );
  const place = (
    <div className="grid grid-cols-2 gap-3">
      {num("place", "Place")}
      {num("fieldSize", "Out of how many teams")}
    </div>
  );

  return (
    <form
      className="space-y-4 rounded-md border border-slate-300 bg-slate-50 p-3"
      noValidate
      aria-label={`${TEAM_LABEL[team]} result`}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h4 className="text-base font-bold text-slate-900">{TEAM_LABEL[team]}</h4>
      {conflict ? <ConflictNotice message={conflict} onReload={() => { router.refresh(); onDone(); }} /> : null}
      {dual ? scores : place}
      <button type="button" onClick={switchKind} className="min-h-11 text-sm font-semibold text-gl-blue underline">
        {dual ? "This was a tournament: enter a place instead" : "This was one opponent: enter a score instead"}
      </button>
      {warnings.length ? (
        <Notice tone="warn">
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <p>You can still save.</p>
        </Notice>
      ) : null}
      <details open={Boolean(saved && (saved.note || saved.links.length)) || undefined}>
        <summary className="flex min-h-11 items-center text-sm font-semibold text-gl-blue underline">Note and links</summary>
        <div className="mt-2 space-y-3">
          <Field label="Note" error={errors.note}>
            {(p) => <input {...p} className={fieldClass} maxLength={300} value={note} onChange={(e) => { setNote(e.target.value); setTouched(true); }} />}
          </Field>
          <p className="text-sm text-slate-700">Team results only. Please don&apos;t name individual fencers.</p>
          <LinksEditor links={links} onChange={(l) => { setLinks(l); setTouched(true); }} max={4} errors={errors} label="Links, such as a replay or the bout list" />
        </div>
      </details>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : "Save result"}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {saved ? (
          <Button variant="danger" className="ml-auto" onClick={() => void remove()}>
            Remove
          </Button>
        ) : null}
      </div>
    </form>
  );
}
