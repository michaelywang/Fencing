/**
 * Types for the official-schedule (DigitalSports / LeagueMinder) competition
 * sync. Pure and client-safe.
 */

/** One competition as published on the athletic department's site (normalized). */
export interface SyncSourceEvent {
  /** "ds:<eventId>" */
  externalId: string;
  eventId: string;
  schoolId: string;
  /** Local date YYYY-MM-DD and 24-hour start time (null = TBA). */
  date: string;
  startTime: string | null;
  homeAway: "home" | "away" | "neutral" | null;
  /** The other team (empty for tournaments / "TBA"). */
  opponent: string;
  /** Special event title, e.g. "Cetrulo Tournament (Boys)" or "Fantastic Friday". */
  eventTitle: string;
  kind: "meet" | "tournament";
  /** Which GL team(s): both unless the official title says Boys or Girls. */
  teams: "both" | "boys" | "girls";
  locationName: string;
  address: string;
  /** Bus departure from "Transportation Arrangements" (24-hour), null if none. */
  busDepart: string | null;
  notes: string;
  /** Approved | Cancelled | Postponed … */
  status: string;
  canceled: boolean;
  /** "Rescheduled from 12-16-26" → 2026-12-16 */
  rescheduledFrom: string | null;
  /** Public "Game Info" page. */
  url: string;
}

/** A field the sync changed (or would change), shown in the report. */
export interface SyncFieldChange {
  field: "date" | "startTime" | "location" | "address" | "busDepart" | "homeAway" | "opponent" | "status" | "teams" | "notes" | "title";
  before: string | null;
  after: string | null;
}

export interface SyncItemReport {
  externalId: string;
  url: string;
  label: string;
  date: string;
  /** new = added to the plan; linked = matched an existing event for the first time; updated; unchanged; missing = no longer listed; skipped */
  action: "new" | "linked" | "updated" | "unchanged" | "missing" | "skipped";
  changes: SyncFieldChange[];
  logicalId: string | null;
  published: boolean;
  note?: string;
}

export interface SyncRunSummary {
  source: string;
  fetchedAt: string;
  found: number;
  counts: { new: number; linked: number; updated: number; unchanged: number; missing: number; skipped: number };
  items: SyncItemReport[];
  warnings: string[];
  applied: boolean;
}
