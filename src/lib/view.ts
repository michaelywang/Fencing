/**
 * A single display model used by every calendar/plan component, built either
 * from a PUBLIC projection (public pages) or from a coach working copy.
 * Coach-only fields are optional and only present on coach views.
 */
import type { PublicBlock, PublicEvent, PublicMeet, PublicNotice } from "./projection";
import type { Block, EventDoc } from "./schemas";
import type { Confirmation, EventKind, EventStatus, PublicationState } from "./constants";
import type { Weapon } from "./weapons";
import type { Curriculum } from "./curriculum";
import { themeMix, toExercises, type MixPart } from "./exercises";
import { weaponSummaries } from "./practice";
import { isCompetition, normalCase, publicTitle } from "./meets";

/** What is live for this event's LOGICAL identity, from this track's point of view (coach-only). */
export interface LiveInfo {
  present: boolean;
  date: string | null;
  startTime: string | null;
  status: string | null;
  sourceTrackId: string | null;
  /** Live generation of the logical event's last public change (0 = never public). */
  generation: number;
  /** The live version changed after this track last reconciled with it AND differs from this working copy. */
  changedSinceBaseline: boolean;
}

export interface EventMeta {
  /** Working-copy (row) id — unique per track variant; used in coach URLs. */
  id: string;
  trackId: string;
  /** Stable logical identity shared across tracks; the public URL is /e/<logicalId>. */
  logicalId: string;
  live: LiveInfo;
  timezone: string;
  version: number;
  publishedVersion: number | null;
  publishedAt: string | null;
  publication: PublicationState;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
  updatedByName: string | null;
  deletedAt: string | null;
  externalRef: string | null;
}

/** Coach-side record: the full private working copy plus metadata. */
export type EventRecord = EventDoc & EventMeta;

export interface LocationLite {
  id: string;
  name: string;
  shortName: string;
  address: string;
  kind?: string;
  archivedAt?: string | null;
}

export type ViewBlock = PublicBlock & { privateNotes?: string; source?: Block["source"]; done?: boolean | null };

export interface ViewEvent {
  id: string;
  kind: EventKind;
  date: string;
  startTime: string | null;
  endTime: string | null;
  title: string;
  confirmation: Confirmation;
  status: EventStatus;
  cancelReason: string;
  location: { name: string; shortName: string; address: string } | null;
  locationNote: string;
  theme: string;
  intensity: number | null;
  targetMinutes: number;
  objectives: string[];
  announcement: string;
  equipment: string[];
  weaponSummaries: Record<Weapon, string>;
  coachAssignments: { shared: string; foil: string; epee: string; saber: string } | null;
  levelNotes: { beginner: string; experienced: string };
  meet: PublicMeet | null;
  links: Array<{ label: string; url: string }>;
  blocks: ViewBlock[];
  /** Exercises per theme, for the color bar on cards and lists. */
  mix?: MixPart[];
  /** Public change notice (e.g. a quick logistics update). */
  notice?: PublicNotice | null;
  timezone?: string;
  // coach-only
  publication?: PublicationState;
  isDemo?: boolean;
  privateNotes?: string;
  completedNotes?: string;
  version?: number;
}

/**
 * Public display model. Official all-capitals titles are shown in normal
 * capitalization, and intensity (a coaching measure) is left off competitions.
 * The stored event is not changed.
 */
export function fromPublic(p: PublicEvent): ViewEvent {
  return { ...p, title: publicTitle(p), theme: normalCase(p.theme), intensity: isCompetition(p) ? null : p.intensity, isDemo: p.title.startsWith("DEMO") };
}

export function fromDoc(id: string, doc: EventDoc, locations: readonly LocationLite[], extra: Partial<ViewEvent> = {}): ViewEvent {
  const loc = doc.locationId ? locations.find((l) => l.id === doc.locationId) : null;
  return {
    id,
    kind: doc.kind,
    date: doc.date,
    startTime: doc.startTime,
    endTime: doc.endTime,
    title: doc.title,
    confirmation: doc.confirmation,
    status: doc.status,
    cancelReason: doc.cancelReason,
    location: loc ? { name: loc.name, shortName: loc.shortName, address: loc.address } : null,
    locationNote: doc.locationNote,
    theme: doc.theme,
    intensity: doc.intensity,
    targetMinutes: doc.targetMinutes,
    objectives: doc.objectives,
    announcement: doc.announcement,
    equipment: doc.equipment,
    weaponSummaries: weaponSummaries(doc.weaponSummaries, doc.blocks),
    coachAssignments: doc.coachAssignments,
    levelNotes: doc.levelNotes,
    meet: doc.meet,
    links: doc.links,
    blocks: doc.blocks,
    privateNotes: doc.privateNotes,
    completedNotes: doc.completedNotes,
    ...extra,
  };
}

export function fromRecord(r: EventRecord, locations: readonly LocationLite[]): ViewEvent {
  return fromDoc(r.id, r, locations, { publication: r.publication, isDemo: r.isDemo, version: r.version });
}

/** Lightweight version for calendars and lists: the color bar instead of the exercises, and no private notes. */
export function asCard(v: ViewEvent, curriculum: Curriculum | null | undefined): ViewEvent {
  return { ...v, mix: themeMix(toExercises(v.blocks, curriculum).filter((e) => e.done !== false)), blocks: [], privateNotes: undefined, completedNotes: undefined };
}

export const toCard = (r: EventRecord, locations: readonly LocationLite[], curriculum: Curriculum | null | undefined): ViewEvent => asCard(fromRecord(r, locations), curriculum);
