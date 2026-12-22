/**
 * Roster entries: name, class year, weapon(s) and team. Nothing else about a
 * student is accepted or stored. Also parses pasted lists and CSV files.
 */
import { z } from "zod";
import { line } from "../schemas";
import { WEAPONS, type Weapon } from "../weapons";
import { TEAMS, TEAM_LABEL, type Team } from "./results";

export const CLASS_YEARS = ["freshman", "sophomore", "junior", "senior"] as const;
export type ClassYear = (typeof CLASS_YEARS)[number];
export const CLASS_YEAR_LABEL: Record<ClassYear, string> = { freshman: "Freshman", sophomore: "Sophomore", junior: "Junior", senior: "Senior" };

const sortWeapons = (list: readonly Weapon[]): Weapon[] => WEAPONS.filter((w) => list.includes(w));

export const cleanName = (raw: string): string => raw.replace(/\s+/g, " ").trim();

export const fencerInputSchema = z.object({
  name: line(80).transform(cleanName).refine((s) => s.length > 0, "Enter the fencer's name"),
  year: z.enum(CLASS_YEARS).nullable().default(null),
  weapons: z.array(z.enum(WEAPONS)).min(1, "Choose at least one weapon").transform(sortWeapons),
  team: z.enum(TEAMS, "Choose girls or boys"),
});
export type FencerInput = z.output<typeof fencerInputSchema>;

export interface PublicFencer {
  id: string;
  name: string;
  year: ClassYear | null;
  weapons: Weapon[];
  team: Team;
}

const plain = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Two spellings of one name (case, accents, spacing) compare equal. */
export const nameKey = (name: string, team: Team): string => `${team}:${plain(cleanName(name))}`;

/** Surname used for sorting ("Jr." and similar endings are skipped). */
export function lastNameOf(name: string): string {
  const parts = cleanName(name).split(" ").filter((p) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(p));
  return parts[parts.length - 1] ?? name;
}

export function initialsOf(name: string): string {
  const first = [...cleanName(name)][0] ?? "";
  const last = cleanName(name).includes(" ") ? ([...lastNameOf(name)][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Seniors first, blank years last, then by surname. */
export function compareFencers(a: Pick<PublicFencer, "name" | "year">, b: Pick<PublicFencer, "name" | "year">): number {
  const rank = (y: ClassYear | null) => (y ? CLASS_YEARS.length - CLASS_YEARS.indexOf(y) : 99);
  return rank(a.year) - rank(b.year) || lastNameOf(a.name).localeCompare(lastNameOf(b.name), "en") || a.name.localeCompare(b.name, "en");
}

export function parseYear(raw: string, seasonEndYear?: number): ClassYear | null | undefined {
  const v = plain(raw).replace(/[.']/g, "").replace(/\s*grade$/, "");
  if (!v || v === "-" || v === "n/a") return null;
  if (/^(f|fr|fresh|freshman|freshmen|9|9th)$/.test(v)) return "freshman";
  if (/^(so|soph|sophomore|10|10th)$/.test(v)) return "sophomore";
  if (/^(j|jr|junior|11|11th)$/.test(v)) return "junior";
  if (/^(sr|sen|senior|12|12th)$/.test(v)) return "senior";
  // Graduation year: the class of the season's last year is the senior class.
  if (seasonEndYear && /^(class of )?20\d\d$/.test(v)) return CLASS_YEARS[3 - (Number(v.slice(-4)) - seasonEndYear)];
  return undefined;
}

export function parseWeapons(raw: string): { weapons: Weapon[]; unknown: string[] } {
  const found: Weapon[] = [];
  const unknown: string[] = [];
  for (const part of plain(raw).split(/[^a-z]+|\band\b/).filter(Boolean)) {
    if (/^(f|foil|foils)$/.test(part)) found.push("foil");
    else if (/^(e|epee|epees)$/.test(part)) found.push("epee");
    else if (/^(s|saber|sabre|sabers|sabres)$/.test(part)) found.push("saber");
    else unknown.push(part);
  }
  return { weapons: sortWeapons(found), unknown };
}

export function parseTeam(raw: string): Team | null {
  const v = plain(raw).replace(/['’]?s?\s*team$/, "").replace(/['’.]/g, "");
  if (/^(g|girl|girls|f|female|w|women|womens)$/.test(v)) return "girls";
  if (/^(b|boy|boys|m|male|men|mens)$/.test(v)) return "boys";
  return null;
}

/** Splits CSV or tab-separated text into rows of cells (quotes, "" escapes and line breaks inside quotes). */
export function splitTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = src.split("\n").find((l) => l.trim()) ?? "";
  const sep = firstLine.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      rows.push([...row, cell.trim()]);
      row = [];
      cell = "";
    } else cell += ch;
  }
  rows.push([...row, cell.trim()]);
  return rows.filter((r) => r.some((c) => c !== ""));
}

const HEADERS: Record<"name" | "year" | "weapon" | "team", RegExp> = {
  name: /^(full |student |fencer )?name$|^(fencer|student)$/,
  year: /^(class( year)?|year|grade|yr)$/,
  weapon: /^weapons?(\(s\))?$/,
  team: /^(team|gender|squad|girls\/boys|boys\/girls)$/,
};

export interface ParsedRow {
  /** 1-based row in the uploaded list. */
  row: number;
  name: string;
  year: ClassYear | null;
  weapons: Weapon[];
  team: Team | null;
  /** The row can't be saved until these are fixed. */
  errors: string[];
  /** Saved anyway; shown so the coach can check. */
  warnings: string[];
}

export interface ParsedRoster {
  rows: ParsedRow[];
  ignoredColumns: string[];
}

/** Reads `name, year, weapon, team` (any order with a header row; that order without one). */
export function parseRoster(text: string, opts: { seasonEndYear?: number } = {}): ParsedRoster {
  const table = splitTable(text);
  if (!table.length) return { rows: [], ignoredColumns: [] };
  const header = table[0].map(plain);
  const at = (k: keyof typeof HEADERS) => header.findIndex((h) => HEADERS[k].test(h));
  const hasHeader = at("name") >= 0;
  const col = hasHeader ? { name: at("name"), year: at("year"), weapon: at("weapon"), team: at("team") } : { name: 0, year: 1, weapon: 2, team: 3 };
  const used = new Set(Object.values(col));
  const ignoredColumns = hasHeader ? table[0].filter((h, i) => h && !used.has(i)) : [];
  const rows: ParsedRow[] = [];
  const seen = new Map<string, ParsedRow>();
  const otherTeam = new Map<string, Team>();

  table.slice(hasHeader ? 1 : 0).forEach((cells, i) => {
    const get = (idx: number) => (idx >= 0 ? (cells[idx] ?? "") : "");
    const errors: string[] = [];
    const warnings: string[] = [];
    let name = cleanName(get(col.name));
    const comma = /^([^,]+),\s*([^,]+)$/.exec(name);
    if (comma) name = cleanName(`${comma[2]} ${comma[1]}`);
    if (!name) errors.push("No name");
    else if (name.length > 80) errors.push("The name is too long");

    const rawYear = get(col.year);
    const year = parseYear(rawYear, opts.seasonEndYear);
    if (year === undefined) warnings.push(`Year “${rawYear.slice(0, 20)}” isn't recognized, so it will be left blank`);

    const rawWeapon = get(col.weapon);
    const { weapons, unknown } = parseWeapons(rawWeapon);
    if (unknown.length) (weapons.length ? warnings : errors).push(`Weapon “${unknown.join(" ").slice(0, 30)}” isn't recognized`);
    else if (!weapons.length) errors.push("No weapon");

    const rawTeam = get(col.team);
    const team = parseTeam(rawTeam);
    if (!team) errors.push(rawTeam ? `Team “${rawTeam.slice(0, 20)}” should be girls or boys` : "No team (girls or boys)");

    const entry: ParsedRow = { row: i + (hasHeader ? 2 : 1), name, year: year ?? null, weapons, team, errors, warnings };
    if (!errors.length && team) {
      const key = nameKey(name, team);
      const first = seen.get(key);
      if (first) {
        first.weapons = sortWeapons([...first.weapons, ...weapons]);
        first.year ??= entry.year;
        first.warnings.push(`Listed again on row ${entry.row}; combined into one entry`);
        return;
      }
      const bare = plain(name);
      const other = otherTeam.get(bare);
      if (other && other !== team) entry.warnings.push(`The same name is also on the ${TEAM_LABEL[other].toLowerCase()} team`);
      otherTeam.set(bare, team);
      seen.set(key, entry);
    }
    rows.push(entry);
  });
  return { rows, ignoredColumns };
}

const csvCell = (v: string) => {
  const safe = /^[=+\-@\t]/.test(v) ? `'${v}` : v; // never a spreadsheet formula
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function rosterCsv(list: ReadonlyArray<Omit<PublicFencer, "id">>): string {
  const label = { foil: "Foil", epee: "Epee", saber: "Saber" } as const;
  const lines = list.map((f) => [f.name, f.year ? CLASS_YEAR_LABEL[f.year] : "", f.weapons.map((w) => label[w]).join("/"), TEAM_LABEL[f.team]].map(csvCell).join(","));
  return ["name,year,weapon,team", ...lines].join("\r\n") + "\r\n";
}
