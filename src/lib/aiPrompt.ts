/**
 * Copy-paste instructions for an AI assistant that turns unorganized notes
 * into the "gl-fencing-plan" import format. Mirrored in docs/IMPORT_FORMAT.md.
 */
export const AI_IMPORT_PROMPT = `You are helping a high school fencing coach (foil, épée, saber) enter planning data into a calendar app.
Convert the notes I paste below into ONE JSON file in the "gl-fencing-plan" format, version 1.
Output only valid JSON (no comments, no explanations) so it can be saved as a .json file and uploaded.

FORMAT (all fields optional unless marked REQUIRED):
{
  "format": "gl-fencing-plan",            // REQUIRED, exactly this
  "version": 1,                           // REQUIRED
  "themes": [                             // curriculum themes (shared by all coaches; matched by key, else by name)
    { "key": "saber-march", "weapon": "saber",            // weapon: all|foil|epee|saber ("all" = footwork, conditioning…)
      "name": "Attacking on the march", "color": "#a6192e",
      "description": "Keep the threat usable as the gap changes.",
      "categories": [ { "key": "direct", "name": "Direct attack" }, { "key": "compound", "name": "Compound attack" }, { "key": "beat", "name": "Beat attack" } ] }
  ],
  "drills": [                             // reusable library drills
    { "key": "saber-feint4-dis-3",        // REQUIRED, unique, lowercase-with-dashes; reuse the same key on later imports to update
      "title": "Feint 4, disengage, finish 3",   // REQUIRED, short (≤ 6 words)
      "weapons": ["saber"],               // any of foil, epee, saber; [] = all weapons
      "category": "technical",            // warmup|footwork|technical|tactical|bouting|lesson|conditioning|break|closing|equipment|other
      "curriculum": { "theme": "saber-march", "category": "compound" },   // or "Attacking on the march / Compound attack"
      "summary": "Show 4, deceive the parry, hit 3.",                     // ONE short sentence
      "sets": "3", "reps": "5 each side", "work": "30 s", "rest": "15 s",  // short, like a workout card
      "steps": ["Feint to 4 on the advance", "Disengage as the parry comes", "Finish to 3 with the lunge"],  // ≤ 4 short bullets
      "cues": ["Small feint", "Finish fast"],
      "diagram": "   o/          \\\\o\\n  /|   -->  <-- |\\\\\\n  / \\\\          / \\\\",   // optional ASCII drawing (keep it ≤ 8 lines)
      "image": "saber-feint4-dis-3.png",  // optional: file name of a picture uploaded together with this JSON
      "durationMin": 10, "equipment": ["Masks","Sabers"],
      "links": [{ "label": "Demo video", "url": "https://..." }],
      "coachNotes": "private, never shown to students" }
  ],
  "seasons": [
    { "name": "2026–27 Season", "startDate": "2026-11-16", "endDate": "2027-03-07",
      "phases": [ { "name": "Winter recess", "startDate": "2026-12-24", "endDate": "2027-01-01", "kind": "break", "focus": "No practice — school closed" } ] }  // only breaks and closures
  ],
  "events": [
    { "key": "2026-12-01-practice",       // stable id so re-importing updates instead of duplicating
      "kind": "practice",                 // practice|meet|tournament|recovery|holiday|other
      "date": "2026-12-01",               // REQUIRED, YYYY-MM-DD
      "start": "15:30", "end": "18:00",   // 24-hour local times; omit for all-day
      "location": "CMS Gold Gym",          // name or short name of a saved location; anything else is kept as venue text
      "title": "...", "theme": "...", "intensity": 3,          // intensity 1 Recovery … 5 Peak
      "anchor": false,                    // true = keep this day's plan in place when an earlier practice is canceled (pre-meet, test days)
      "targetMinutes": 150, "confirmation": "confirmed",        // or "tentative"
      "status": "scheduled",                // or "canceled" (+ "cancelReason")
      "announcement": "public note to fencers", "equipment": ["..."],
      "coaches": { "shared": "Coach A", "foil": "...", "epee": "...", "saber": "..." },
      "privateNotes": "coach-only",
      "meet": { "opponent": "...", "homeAway": "away", "reportTime": "14:30", "busDepart": "14:45", "busReturn": "19:30", "address": "...", "details": "..." },
      "blocks": [                           // the timed practice plan, IN ORDER
        { "lane": "shared", "duration": 15, "title": "Dynamic warm-up", "category": "warmup", "curriculum": "Conditioning and athleticism" },
        { "lane": "saber", "duration": 10, "drill": "saber-feint4-dis-3" },
        { "lane": "foil",  "duration": 10, "drill": "foil-parry4-riposte", "sets": "4", "reps": "6" },   // block fields override the drill's
        { "lane": "epee",  "duration": 10, "title": "Point ladder", "category": "technical", "summary": "Hit hand, forearm, shoulder in order.", "curriculum": "Distance and the advanced target" },
        { "lanes": ["foil","epee"], "duration": 20, "title": "Joint point control" },
        { "lane": "shared", "duration": 10, "title": "Water break", "category": "break" }
      ] }
  ]
}

RULES
- Foil, épée and saber blocks happen AT THE SAME TIME. Do not add their minutes together.
- Omit "start" on blocks: the app schedules them in order. A shared block begins when every weapon group is free; a weapon block follows the previous block of that weapon.
- For a standard practice, shared blocks + each weapon's blocks should add up to targetMinutes (default 150) for EVERY weapon.
- KEEP IT SHORT, like a weight-room card: title ≤ 6 words, one-sentence "summary", sets/reps such as "3" and "5 each side", work/rest such as "30 s"/"15 s", at most 4 steps of ≤ 12 words. No paragraphs.
- Map every drill to ONE curriculum theme and category for its weapon ("curriculum"). Footwork, conditioning and bouting themes use weapon "all". Reuse existing theme names exactly; add a theme under "themes" only when nothing fits.
- To reuse a drill, define it once under "drills" and reference its key in blocks ("drill": "key"). Block fields override the drill's (e.g. a progressive variation, different sets/reps or cues).
- To show progression across the season, reuse the same drill key with different sets/reps/cues on later dates instead of creating near-duplicate drills.
- Only include season phases for breaks and closures (winter recess, holidays, facility closures) with "kind": "break".
- Mark pre-meet and other must-keep practices "anchor": true.
- Put lineup thoughts, injuries or evaluations only in privateNotes/coachNotes — never in announcement, notes, or titles. Better still, leave student personal data out entirely.
- Use 24-hour HH:MM times and YYYY-MM-DD dates. Leave out anything you don't know rather than guessing.
- Mark meets you are unsure of as "confirmation": "tentative".
- The app imports today and later by default; past practices stay as they happened.

MY NOTES:
`;
