import { THEME_WEAPONS, type Curriculum } from "./curriculum";

/**
 * Copy-paste instructions for an AI assistant that turns loose notes into the
 * "gl-fencing-plan" import format, with the team's own themes filled in.
 * docs/IMPORT_FORMAT.md describes the same format for people.
 */
export function aiImportPrompt(curriculum: Curriculum): string {
  const themes = THEME_WEAPONS.flatMap((w) =>
    curriculum.themes
      .filter((t) => t.weapon === w && !t.archived)
      .map((t) => {
        const subs = t.categories.filter((c) => !c.archived).map((c) => c.name);
        return `- ${t.name}${w === "all" ? "" : ` (${w} only)`}${subs.length ? `: ${subs.join("; ")}` : ""}`;
      }),
  );
  return `You are helping a high school fencing coach (foil, épée, saber) put practices on a calendar website.
Turn the notes I paste at the end into ONE JSON file in the "gl-fencing-plan" format, version 1.
Answer with valid JSON only (no comments, no explanations), so I can save it as a .json file and upload it.

FORMAT (leave out whatever my notes don't say; only the fields marked REQUIRED have to be there)
{
  "format": "gl-fencing-plan",            // REQUIRED, exactly this
  "version": 1,                           // REQUIRED
  "events": [
    { "key": "2027-01-04-practice",       // stable id: importing the same key again updates the event instead of adding another
      "kind": "practice",                 // practice, meet, tournament, recovery, holiday or other
      "date": "2027-01-04",               // REQUIRED, YYYY-MM-DD
      "start": "17:30", "end": "20:00",   // 24-hour local time; leave out for all day
      "location": "CMS Gold Gym",
      "title": "Distance and parry-riposte",
      "announcement": "a note that students and parents see",
      "privateNotes": "only coaches see this",
      "exercises": [                      // in the order they happen
        { "theme": "Warm-up", "subcategory": "Dynamic mobility", "name": "Leg swings",
          "sets": 2, "reps": 10, "repsNote": "each leg, each direction" },
        { "theme": "Footwork and distance", "name": "Partner mirror",
          "description": "One leads, one keeps the distance.",
          "sets": 3, "reps": 2, "repsNote": "1 rep = the width of the gym, once for each partner" },
        { "theme": "Blade work", "subcategory": "Parry and riposte", "name": "Parry 4, direct riposte",
          "weapons": ["foil"], "sets": 3, "reps": 10, "video": "https://..." }
      ] },
    { "key": "2027-01-06-meet", "kind": "meet", "date": "2027-01-06", "start": "16:00",
      "confirmation": "tentative",        // or "confirmed"
      "meet": { "opponent": "...", "homeAway": "away", "busDepart": "14:45", "address": "..." } }
  ]
}

THEMES THE TEAM USES (theme: subcategories)
${themes.join("\n")}

RULES
- Keep it short. An exercise is a name of up to 6 words, sets and reps. Add a description only when the name doesn't say it all, and keep it to one sentence.
- "sets" and "reps" are numbers or short text such as "8–10". When a rep isn't simply one repetition, say what it is in "repsNote", for example "1 rep = the width of the gym".
- Use the theme and subcategory names above exactly as they are written. Make up a new one only when nothing fits.
- Leave "weapons" out when everyone does the exercise. Otherwise list foil, epee and saber as needed.
- Leave out water breaks, setting up and minutes.
- Never write names of students, injuries or evaluations.
- Don't guess. Leave out what you don't know, and mark meets you are not sure about as "confirmation": "tentative".

MY NOTES:
`;
}
