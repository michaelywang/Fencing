"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import type { SyncRunSummary, SyncItemReport } from "@/lib/competitionTypes";
import { formatClock, formatDateMedium, formatTimestamp } from "@/lib/dates";
import { Button, Card, Notice, buttonClass, cx, inputClass } from "@/components/ui";
import { useCoach, useToast } from "./CoachContext";

interface Comp {
  id: string;
  logicalId: string;
  date: string;
  startTime: string | null;
  kind: string;
  title: string;
  status: string;
  publication: string;
  opponent: string;
  homeAway: string | null;
  busDepart: string | null;
  teams: string;
  venue: string;
  official: { url: string; busDepart: string | null; startTime: string | null; missingSince: string | null } | null;
}

export interface AttentionItem {
  logicalId: string;
  title: string;
  date: string;
  issues: string[];
  /** The copy to edit in the selected track; null when this track doesn't have the meet. */
  editId: string | null;
}

interface Status {
  sourceUrl: string;
  autoPublish: boolean;
  lastRun: { startedAt: string; status: string; trigger: string; error: string | null } | null;
  lastSuccess: { startedAt: string } | null;
  runs: Array<{ id: string; startedAt: string; status: string; trigger: string; error: string | null; counts: SyncRunSummary["counts"] | null }>;
  cronSecretConfigured: boolean;
}

const ACTION: Record<SyncItemReport["action"], { label: string; cls: string }> = {
  new: { label: "Added", cls: "bg-emerald-100 text-emerald-900" },
  linked: { label: "Linked", cls: "bg-sky-100 text-sky-900" },
  updated: { label: "Updated", cls: "bg-amber-100 text-amber-950" },
  unchanged: { label: "Up to date", cls: "bg-slate-100 text-slate-700" },
  missing: { label: "Not on official site", cls: "bg-red-100 text-red-900" },
  skipped: { label: "Skipped", cls: "bg-slate-100 text-slate-700" },
};

const FIELD: Record<string, string> = {
  date: "Date",
  startTime: "Start",
  location: "Venue",
  address: "Address",
  busDepart: "Bus departs",
  homeAway: "Home/away",
  opponent: "Opponent",
  status: "Status",
  teams: "Teams",
  notes: "Official notes",
  title: "Title",
};

const show = (field: string, v: string | null) => {
  if (v === null || v === "") return "—";
  if (field === "startTime" || field === "busDepart") return formatClock(v);
  if (field === "date") return formatDateMedium(v);
  if (field === "teams") return v === "both" ? "Boys & girls" : v === "boys" ? "Boys" : "Girls";
  return v;
};

/**
 * Competitions: the team's meets compared with the athletic department's
 * official schedule (bus departure times included). Checked automatically
 * every day; "Check now" runs it immediately and shows exactly what changed.
 */
export function CompetitionsPage({
  trackId,
  trackName,
  today,
  status,
  lastSummary,
  lastSummaryAt,
  competitions,
  attention,
}: {
  trackId: string;
  trackName: string;
  today: string;
  status: Status;
  lastSummary: SyncRunSummary | null;
  lastSummaryAt: string | null;
  competitions: Comp[];
  attention: AttentionItem[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { user, settings } = useCoach();
  const [busy, setBusy] = useState<null | "run" | "preview">(null);
  const [summary, setSummary] = useState<SyncRunSummary | null>(lastSummary);
  const [summaryAt, setSummaryAt] = useState<string | null>(lastSummaryAt);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState(status.sourceUrl);
  const [autoPublish, setAutoPublish] = useState(status.autoPublish);
  const fmt = (v: string) => formatTimestamp(v, settings.timezone);

  async function run(dryRun: boolean) {
    setBusy(dryRun ? "preview" : "run");
    setError(null);
    try {
      const r = await api<{ status: string; summary: SyncRunSummary | null }>("/api/competitions/sync", { body: { dryRun } });
      setSummary(r.summary);
      setSummaryAt(new Date().toISOString());
      const c = r.summary?.counts;
      toast({
        tone: "success",
        message: dryRun
          ? `Preview only — nothing changed. ${c ? `${c.new} new, ${c.updated + c.linked} with changes.` : ""}`
          : `Checked the official schedule: ${c ? `${c.new} added, ${c.updated} updated, ${c.linked} linked, ${c.unchanged} already up to date.` : "done."}`,
      });
      if (!dryRun) router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach the official schedule.");
    } finally {
      setBusy(null);
    }
  }

  async function saveSettings() {
    try {
      await api("/api/competitions/settings", { method: "PATCH", body: { sourceUrl: url, autoPublish } });
      toast({ tone: "success", message: "Saved." });
      router.refresh();
    } catch (e) {
      toast({ tone: "error", message: e instanceof ApiError ? e.message : "Could not save." });
    }
  }

  const changed = summary?.items.filter((i) => i.action !== "unchanged") ?? [];
  const upcoming = competitions.filter((c) => c.date >= today);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold text-slate-900">Competitions</h1>
        <Button variant="secondary" disabled={!!busy || !status.sourceUrl} onClick={() => void run(true)}>
          {busy === "preview" ? "Checking…" : "Preview changes"}
        </Button>
        <Button variant="primary" disabled={!!busy || !status.sourceUrl} onClick={() => void run(false)} data-testid="sync-now">
          {busy === "run" ? "Checking…" : "Check official schedule now"}
        </Button>
      </div>
      {attention.length ? (
        <section aria-labelledby="attention-heading" className="rounded-lg border border-amber-300 bg-amber-50" data-testid="needs-attention">
          <div className="px-4 py-3">
            <h2 id="attention-heading" className="text-base font-bold text-amber-950">
              Needs attention ({attention.length})
            </h2>
            <p className="text-sm text-amber-950">What families see now for upcoming published meets. Fix each one, then publish it.</p>
          </div>
          <ul className="divide-y divide-amber-200 border-t border-amber-200 bg-white">
            {attention.map((a) => (
              <li key={a.logicalId} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-bold text-slate-900">
                    {a.title}, {formatDateMedium(a.date)}
                  </p>
                  <ul className="ml-4 list-disc text-slate-800">
                    {a.issues.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
                {a.editId ? (
                  <Link href={`/coach/e/${a.editId}?track=${trackId}`} aria-label={`Fix ${a.title}`} className={buttonClass("secondary", "sm")}>
                    Fix
                  </Link>
                ) : (
                  <span className="text-slate-600">Not in {trackName}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="text-sm text-slate-600">
        Meets and tournaments are compared with the athletic department&apos;s schedule — date, start time, venue, Boys/Girls, cancellations and the{" "}
        <strong>bus departure time</strong> from each event&apos;s “Game Info”. This runs automatically once a day; changes reach every planning track and, for published
        events, students right away with a short “Updated” notice.
        {status.lastSuccess ? ` Last successful check: ${fmt(status.lastSuccess.startedAt)}.` : " Not checked yet."}
      </p>
      {status.lastRun?.status === "error" ? <Notice tone="warn">The last automatic check failed ({fmt(status.lastRun.startedAt)}): {status.lastRun.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {summary ? (
        <Card className="space-y-2 p-3" data-testid="sync-summary">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">{summary.applied ? "Last check" : "Preview (nothing was changed)"}</h2>
            {summaryAt ? <span className="text-xs text-slate-600">{fmt(summaryAt)}</span> : null}
            <span className="text-xs text-slate-600">
              · {summary.found} on the official schedule · {summary.counts.new} added · {summary.counts.updated} updated · {summary.counts.linked} linked · {summary.counts.unchanged} up to date
              {summary.counts.missing ? ` · ${summary.counts.missing} missing` : ""}
            </span>
          </div>
          {summary.warnings.length ? (
            <Notice tone="warn">
              <ul className="ml-4 list-disc">
                {summary.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Notice>
          ) : null}
          {changed.length ? (
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white text-sm">
              {changed.map((i) => (
                <li key={i.externalId} className="flex flex-wrap items-start gap-2 px-3 py-2">
                  <span className={cx("rounded px-1.5 py-0.5 text-xs font-bold", ACTION[i.action].cls)}>{ACTION[i.action].label}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-slate-900">{i.label}</span> · {formatDateMedium(i.date)}
                    {i.changes.length ? (
                      <span className="block text-xs text-slate-700">
                        {i.changes.map((c) => (
                          <span key={c.field} className="mr-3 inline-block">
                            {FIELD[c.field] ?? c.field}: <s className="text-slate-500">{show(c.field, c.before)}</s> → <strong>{show(c.field, c.after)}</strong>
                          </span>
                        ))}
                      </span>
                    ) : null}
                    {i.note ? <span className="block text-xs text-slate-600">{i.note}</span> : null}
                  </span>
                  <a href={i.url} target="_blank" rel="noopener" className="text-xs font-semibold text-gl-blue underline">
                    Game Info ↗
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-700">Everything matches the official schedule.</p>
          )}
        </Card>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">Upcoming competitions in {trackName}</h2>
        {upcoming.length === 0 ? <p className="text-sm text-slate-600">None yet. Run a check to add them from the official schedule.</p> : null}
        <ul className="grid gap-2 md:grid-cols-2">
          {upcoming.map((c) => {
            const busMismatch = c.official && c.official.busDepart !== c.busDepart;
            return (
              <li key={c.id} className={cx("rounded-lg border bg-white p-3 text-sm", c.status === "canceled" ? "border-red-300" : "border-slate-200")}>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{formatDateMedium(c.date)}</span>
                  <span className="text-slate-700">{c.startTime ? formatClock(c.startTime) : "Time TBA"}</span>
                  {c.status === "canceled" ? <span className="rounded bg-red-100 px-1.5 text-xs font-bold text-red-900">Canceled</span> : null}
                  {c.teams !== "both" ? <span className="rounded bg-slate-100 px-1.5 text-xs font-semibold text-slate-800">{c.teams === "boys" ? "Boys" : "Girls"} only</span> : null}
                  <span className="ml-auto text-xs text-slate-500">{c.publication === "draft" ? "Not published" : c.publication === "changed" ? "Unpublished changes" : "Published"}</span>
                </p>
                <p className="font-semibold text-slate-900">
                  {c.title || (c.opponent ? `${c.homeAway === "home" ? "vs" : "at"} ${c.opponent}` : c.kind)}
                </p>
                <p className="text-slate-700">
                  {c.venue || "Venue TBA"} · Bus: {c.busDepart ? formatClock(c.busDepart) : c.homeAway === "home" ? "home meet" : "—"}
                </p>
                <p className="mt-1 flex flex-wrap gap-3 text-xs">
                  {c.official ? (
                    <>
                      <span className={cx("font-semibold", busMismatch ? "text-amber-800" : "text-emerald-800")}>
                        {c.official.missingSince ? "No longer on the official schedule" : busMismatch ? `Official bus: ${c.official.busDepart ? formatClock(c.official.busDepart) : "none"} (your copy differs)` : "✓ Matches the official schedule"}
                      </span>
                      <a className="font-semibold text-gl-blue underline" href={c.official.url} target="_blank" rel="noopener">
                        Game Info ↗
                      </a>
                    </>
                  ) : (
                    <span className="text-slate-500">Not linked to the official schedule</span>
                  )}
                  <Link className="font-semibold text-gl-blue underline" href={`/coach/e/${c.id}?track=${trackId}`}>
                    Edit
                  </Link>
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <Card className="space-y-2 p-3">
        <h2 className="text-base font-bold text-slate-900">Settings</h2>
        <label className="block text-sm">
          <span className="font-semibold text-slate-800">Official team schedule page</span>
          <input className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} disabled={user.role !== "admin"} placeholder="https://wearegl.digitalsports.com/team/coed-fencing/?…&ds_menu=schedule" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={autoPublish} onChange={(e) => setAutoPublish(e.target.checked)} disabled={user.role !== "admin"} />
          Publish new competitions and changed logistics automatically (students see them right away)
        </label>
        {user.role === "admin" ? (
          <Button size="sm" onClick={() => void saveSettings()}>
            Save settings
          </Button>
        ) : (
          <p className="text-xs text-slate-600">Administrators can change these settings.</p>
        )}
        <p className="text-xs text-slate-600">
          Daily check: Vercel runs it every morning{status.cronSecretConfigured ? " (protected by CRON_SECRET)" : ""}, and it also runs in the background when a coach opens the planner if more
          than a day has passed. Recent checks:{" "}
          {status.runs.slice(0, 5).map((r) => (
            <span key={r.id} className="mr-2 inline-block">
              {fmt(r.startedAt)} {r.trigger} {r.status === "ok" ? "✓" : r.status === "preview" ? "(preview)" : r.status === "error" ? "✗" : r.status}
            </span>
          ))}
        </p>
      </Card>
    </div>
  );
}
