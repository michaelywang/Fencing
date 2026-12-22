/** Team results: validation, friendly checks and season records (pure functions). */
import { z } from "zod";
import { line } from "../schemas";
import { WEAPONS, WEAPON_LABEL, type Weapon } from "../weapons";
import { hubLinkSchema, type HubLink } from "./links";

export const TEAMS = ["girls", "boys"] as const;
export type Team = (typeof TEAMS)[number];
export const TEAM_LABEL: Record<Team, string> = { girls: "Girls", boys: "Boys" };

/** A dual meet has nine bouts per weapon, 27 in all. */
export const DUAL_BOUTS = 27;
export const WEAPON_BOUTS = 9;

const count = (max: number, what: string) => z.number(`${what} must be a number`).int().min(0, `${what} can't be negative`).max(max, `${what} can't be more than ${max}`).nullable().default(null);

export const resultInputSchema = z
  .object({
    glScore: count(99, "GL score"),
    oppScore: count(99, "Opponent score"),
    saber: count(WEAPON_BOUTS, "Saber wins"),
    foil: count(WEAPON_BOUTS, "Foil wins"),
    epee: count(WEAPON_BOUTS, "Épée wins"),
    place: count(500, "Place"),
    fieldSize: count(500, "Field size"),
    note: line(300).default("").transform((s) => s.trim()),
    links: z.array(hubLinkSchema).max(4, "Up to four links").default([]),
  })
  .superRefine((r, ctx) => {
    if ((r.glScore === null) !== (r.oppScore === null)) ctx.addIssue({ code: "custom", path: ["oppScore"], message: "Enter both scores" });
    if (r.glScore === null && r.place === null) ctx.addIssue({ code: "custom", path: ["glScore"], message: "Enter the score (or the place, for a tournament)" });
    if (r.place !== null && r.place < 1) ctx.addIssue({ code: "custom", path: ["place"], message: "Place starts at 1" });
    if (r.place !== null && r.fieldSize !== null && r.fieldSize < r.place) ctx.addIssue({ code: "custom", path: ["fieldSize"], message: "The field can't be smaller than the place" });
  });
export type ResultInput = z.output<typeof resultInputSchema>;

export interface TeamResult {
  team: Team;
  glScore: number | null;
  oppScore: number | null;
  saber: number | null;
  foil: number | null;
  epee: number | null;
  place: number | null;
  fieldSize: number | null;
  note: string;
  links: HubLink[];
}

/** Things worth a second look. They never block saving. */
export function resultWarnings(r: Pick<TeamResult, "glScore" | "oppScore" | Weapon>): string[] {
  const out: string[] = [];
  if (r.glScore === null || r.oppScore === null) return out;
  const total = r.glScore + r.oppScore;
  if (total !== DUAL_BOUTS) out.push(`The scores add up to ${total} bouts. A dual meet has ${DUAL_BOUTS}.`);
  if (WEAPONS.every((w) => r[w] !== null)) {
    const sum = WEAPONS.reduce((n, w) => n + (r[w] ?? 0), 0);
    if (sum !== r.glScore) out.push(`Saber, foil and épée add up to ${sum}, but the GL score is ${r.glScore}.`);
  } else if (WEAPONS.some((w) => r[w] !== null)) {
    out.push(`Still missing: ${WEAPONS.filter((w) => r[w] === null).map((w) => WEAPON_LABEL[w]).join(" and ")} wins.`);
  }
  return out;
}

export interface SeasonRecord {
  wins: number;
  losses: number;
  ties: number;
}

/** Wins and losses from dual meets with a score (tournament places don't count). */
export function seasonRecord(results: ReadonlyArray<Pick<TeamResult, "team" | "glScore" | "oppScore">>, team: Team): SeasonRecord {
  const rec: SeasonRecord = { wins: 0, losses: 0, ties: 0 };
  for (const r of results) {
    if (r.team !== team || r.glScore === null || r.oppScore === null) continue;
    if (r.glScore > r.oppScore) rec.wins++;
    else if (r.glScore < r.oppScore) rec.losses++;
    else rec.ties++;
  }
  return rec;
}

export const recordText = (r: SeasonRecord): string => `${r.wins}–${r.losses}${r.ties ? `–${r.ties}` : ""}`;

export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

export type Outcome = "win" | "loss" | "tie";
export function outcomeOf(r: Pick<TeamResult, "glScore" | "oppScore">): Outcome | null {
  if (r.glScore === null || r.oppScore === null) return null;
  return r.glScore > r.oppScore ? "win" : r.glScore < r.oppScore ? "loss" : "tie";
}

/** The GL teams an event is for. */
export const teamsOf = (teams: "both" | Team | undefined | null): Team[] => (teams === "girls" || teams === "boys" ? [teams] : [...TEAMS]);

export interface PublicResultEvent {
  id: string;
  seasonId: string;
  date: string;
  kind: string;
  title: string;
  opponent: string;
  homeAway: "home" | "away" | "neutral" | null;
  results: TeamResult[];
}
