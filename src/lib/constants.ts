/** Domain vocabularies shared by the server, the editor, and the public site. */

export const EVENT_KINDS = ["practice", "meet", "tournament", "recovery", "holiday", "other"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  practice: "Practice",
  meet: "Meet",
  tournament: "Tournament",
  recovery: "Recovery day",
  holiday: "Holiday / no practice",
  /** Stored as "other"; families see it as a team event (potluck, Media Day, Senior Night, banquet). */
  other: "Team event",
};

/** Kinds that carry exercises (blocks). */
export const PLAN_KINDS: readonly EventKind[] = ["practice", "recovery"];
/** Kinds that are competitions (shown on the season overview). */
export const COMPETITION_KINDS: readonly EventKind[] = ["meet", "tournament"];

export const CONFIRMATIONS = ["confirmed", "tentative"] as const;
export type Confirmation = (typeof CONFIRMATIONS)[number];

export const EVENT_STATUSES = ["scheduled", "canceled"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export type PublicationState = "draft" | "published" | "changed";
export const PUBLICATION_LABEL: Record<PublicationState, string> = {
  draft: "Draft",
  published: "Published",
  changed: "Unpublished changes",
};

export const BLOCK_CATEGORIES = [
  "warmup",
  "footwork",
  "technical",
  "tactical",
  "bouting",
  "lesson",
  "conditioning",
  "break",
  "closing",
  "equipment",
  "other",
] as const;
export type BlockCategory = (typeof BLOCK_CATEGORIES)[number];

export const HOME_AWAY = ["home", "away", "neutral"] as const;
export type HomeAway = (typeof HOME_AWAY)[number];
export const HOME_AWAY_LABEL: Record<HomeAway, string> = {
  home: "Home",
  away: "Away",
  neutral: "Neutral site",
};

export const DRILL_LEVELS = ["beginner", "intermediate", "experienced", "all"] as const;
export type DrillLevel = (typeof DRILL_LEVELS)[number];

export const DEFAULT_TIMEZONE = "America/New_York";
export const DEFAULT_PRACTICE_MINUTES = 150;
export const DEFAULT_PRACTICE_START = "15:30";
