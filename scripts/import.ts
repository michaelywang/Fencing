/**
 * Import a planning file (gl-fencing-plan JSON) or an iCalendar file (.ics)
 * directly into the database — for an assistant or developer entering data
 * on a coach's behalf. Everything arrives as DRAFTS credited to the given coach.
 *
 *   npm run import -- plan.json --as coach@example.com --track "Track B"            # dry run (default): report only
 *   npm run import -- plan.json --as coach@example.com --track "Track B" --apply    # actually import
 *   npm run import -- meets.ics --as coach@example.com --track <track-id> --apply [--confirmed] [--kind tournament]
 *
 * --track     REQUIRED: a track id, a track name ("Track B"), or "Season name/Track name".
 * --shared    explicitly create/update SHARED drills, templates, venues and season dates
 *             (otherwise they stay track-only and the report lists the proposed shared changes).
 * --replace   the file REPLACES this track's plan: events of the file's kinds that are not in the
 *             file go to Trash (one restorable batch). Without it, nothing is removed.
 * --include-past  also change (and with --replace, remove) PAST events. By default events dated
 *             before today are skipped and past/logged practices are never touched.
 * --images <dir>  pictures (PNG/JPEG/GIF/WebP) to store with the import; blocks/drills name them with
 *             "image": "<file name>", or a picture named like a drill key/title links automatically.
 * Imports never change the public schedule.
 *
 * Requires DATABASE_URL (the same database the site uses).
 */
import "./env";
import fs from "node:fs";
import { closeDb } from "@/server/db";
import { findUserByEmail } from "@/server/services/accounts";
import { runImport } from "@/server/services/transfer";
import { getSettings } from "@/server/services/settings";
import { listWorkspaces } from "@/server/services/scope";
import { icsToImport } from "@/lib/ics";
import path from "node:path";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const VALUE_FLAGS = new Set(["--as", "--track", "--kind", "--images"]);
  const argv = process.argv.slice(2);
  const file = argv.find((a, i) => !a.startsWith("--") && !VALUE_FLAGS.has(argv[i - 1] ?? ""));
  const email = arg("--as");
  const apply = process.argv.includes("--apply");
  if (!file || !email) throw new Error('Usage: npm run import -- <file.json|file.ics> --as <coach-email> --track "<track>" [--apply] [--replace] [--include-past] [--images <dir>] [--shared] [--confirmed] [--kind meet|tournament|other]');
  const trackArg = arg("--track");
  const workspaces = await listWorkspaces();
  const all = workspaces.flatMap((s) => s.tracks.map((t) => ({ s, t })));
  if (!trackArg) {
    console.log("Choose the target track with --track. Available tracks:");
    for (const { s, t } of all) console.log(`  ${s.name}/${t.name}   (${t.id})`);
    throw new Error("--track is required.");
  }
  const [seasonPart, trackPart] = trackArg.includes("/") ? trackArg.split("/", 2) : [null, trackArg];
  const matches = all.filter(({ s, t }) => t.id === trackArg || (t.name.toLowerCase() === trackPart!.toLowerCase() && (!seasonPart || s.name.toLowerCase() === seasonPart.toLowerCase())));
  if (matches.length !== 1) throw new Error(matches.length ? `“${trackArg}” matches several tracks; use "Season/Track" or the track id.` : `No active track matches “${trackArg}”.`);
  const target = matches[0];
  const user = await findUserByEmail(email);
  if (!user || user.disabledAt) throw new Error(`No active account uses ${email}.`);
  const text = fs.readFileSync(file, "utf8");
  let data: unknown;
  if (file.toLowerCase().endsWith(".ics")) {
    const settings = await getSettings();
    const kind = (arg("--kind") as "meet" | "tournament" | "other" | undefined) ?? "meet";
    const converted = icsToImport(text, { timezone: settings.timezone, kind, tentative: !process.argv.includes("--confirmed") });
    console.log(`Converted ${converted.count} calendar entries.`);
    for (const w of converted.warnings) console.log(`  ! ${w}`);
    data = converted.data;
  } else {
    data = JSON.parse(text);
  }
  const imageDir = arg("--images");
  const imageFiles = imageDir
    ? fs
        .readdirSync(imageDir)
        .filter((f) => /\.(png|jpe?g|gif|webp)$/i.test(f))
        .map((f) => ({ name: f, data: fs.readFileSync(path.join(imageDir, f)) }))
    : [];
  const report = await runImport({ id: user.id, email: user.email, name: user.name, role: user.role }, data, {
    dryRun: !apply,
    trackId: target.t.id,
    updateShared: process.argv.includes("--shared"),
    scope: process.argv.includes("--include-past") ? "all" : "future",
    replace: process.argv.includes("--replace"),
    imageFiles,
  });
  console.log(`Target: ${target.s.name} / ${target.t.name}${report.sharedMode ? " (shared library changes ENABLED)" : ""}`);
  console.log(apply ? (report.ok ? "Imported (as drafts in this track)." : "Import FAILED — nothing was saved.") : report.ok ? "Dry run OK — nothing saved. Re-run with --apply to import." : "Dry run found errors — nothing saved.");
  for (const [k, v] of Object.entries(report.counts)) if (v.created || v.updated || v.unchanged) console.log(`  ${k}: ${v.created} new, ${v.updated} updated, ${v.unchanged} unchanged`);
  console.log(`  dates: ${report.scope === "all" ? "past and future (--include-past)" : `today (${report.today}) and later; past practices untouched`}`);
  if (report.skippedPast) console.log(`  skipped ${report.skippedPast} past-dated event(s) in the file`);
  for (const k of report.keptPast) console.log(`  = kept as it happened: ${k}`);
  if (report.removed.length) console.log(`  - ${report.removed.length} event(s) not in the file ${apply ? "moved" : "would move"} to Trash (one batch)`);
  for (const c of report.curriculumChanges) console.log(`  ◆ ${c}`);
  if (imageFiles.length || report.images.linked || report.images.missing.length) console.log(`  pictures: ${imageFiles.length} file(s), ${report.images.linked} linked${report.images.missing.length ? `, not found: ${report.images.missing.join(", ")}` : ""}`);
  for (const c of report.sharedChanges) console.log(`  ~ ${c}`);
  for (const c of report.conflicts) console.log(`  ? ${c}`);
  for (const e of report.errors) console.log(`  ✗ ${e}`);
  for (const w of report.warnings) console.log(`  ! ${w}`);
  if (!report.ok) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
