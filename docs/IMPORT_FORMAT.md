# Import format (`gl-fencing-plan`, version 1)

Use this format to load many practices and meets at once. The usual way:

1. In the coach planner, open **Import** and choose **Copy prompt**. Paste it into an AI assistant, with your notes at the end. The prompt already lists the team's own themes.
2. Save the JSON it returns as a `.json` file.
3. Back on **Import → Planning file (JSON)**, upload it and choose **Check file**. Nothing is saved yet. You see what would be added or changed, and any errors.
4. Choose **Import**. Everything is saved in one step (all or nothing). New and changed events are **drafts** until you publish them.

**Dates: today and later by default.** Events in the file dated before today are skipped, and past (or already logged) practices in the track are never changed or removed. Tick *Include past dates* on the Import page (CLI: `--include-past`) to let the file change the past too.

**Replace or add.** *Replace this track's plan* (default on the page; CLI: `--replace`) moves events that the file no longer contains to Trash as one batch you can restore. It only looks at the kinds of events that are in the file (for example practices), within the dates above. *Add and update only* leaves everything else alone.

Importing a file again updates the items with the same `key` instead of adding them twice. Identical items are left untouched. Imports never publish anything and never touch the public site.

A complete example is at [`public/examples/gl-fencing-import-example.json`](../public/examples/gl-fencing-import-example.json). It can also be downloaded from the Import page, and the automated tests import it.

## The short form

```json
{
  "format": "gl-fencing-plan",
  "version": 1,
  "events": [
    {
      "key": "2027-01-04-practice",
      "kind": "practice",
      "date": "2027-01-04",
      "start": "17:30",
      "end": "20:00",
      "location": "CMS Gold Gym",
      "title": "Distance and parry-riposte",
      "exercises": [
        { "theme": "Warm-up", "subcategory": "Dynamic mobility", "name": "Leg swings", "sets": 2, "reps": 10, "repsNote": "each leg, each direction" },
        { "theme": "Footwork and distance", "name": "Partner mirror", "description": "One leads, one keeps the distance.", "sets": 3, "reps": 2, "repsNote": "1 rep = the width of the gym, once for each partner" },
        { "theme": "Blade work", "subcategory": "Parry and riposte", "name": "Parry 4, direct riposte", "weapons": ["foil"], "sets": 3, "reps": 10 }
      ]
    }
  ]
}
```

### Exercises

List them in the order they happen. Only `name` is required.

| Field | Notes |
| --- | --- |
| `name` | A few words |
| `theme`, `subcategory` | Names as they are on the *Themes* page (or their keys). One the site doesn't have yet is **added**, and the check lists it. Without a theme the exercise shows under *Other* |
| `description` | One line on how to do it |
| `sets`, `reps` | Numbers or short text: `3`, `"8–10"`, `"30 sec"` |
| `repsNote` | The footnote: what one rep is, for example `"1 rep = the width of the gym"` |
| `weapons` | `["foil"]`, `["foil", "epee"]` … Leave it out when everyone does the exercise |
| `video` | A YouTube link or any other web address |
| `privateNotes` | Only coaches see it |

### Events

| Field | Notes |
| --- | --- |
| `key` | Stable identifier, e.g. `2027-01-04-practice`. Importing the same key into the same track again updates that track's event. A published event gets the import as an **unpublished change**, so students keep the old version until you publish. Exports use the import key, or the event's logical id when it has none, so an export that is imported again updates the original events |
| `kind` | `practice` (default), `meet`, `tournament`, `recovery`, `holiday`, `other` (*Team event* on the site) |
| `date` | Required. `YYYY-MM-DD` (in the team's time zone) |
| `start`, `end` | `HH:MM`, 24-hour local time. Practices without them get the team's usual start and length. Leave both out for all-day items |
| `location` | Name or short name of a saved location (`CMS Gold Gym`, `GL Red Gym` …). Anything else is kept as text, with a warning |
| `title` | |
| `exercises` | The practice, see above |
| `announcement` | Shown to students and parents |
| `privateNotes`, `completedNotes` | Only coaches see them: before and after practice |
| `coaches` | `{ shared, foil, epee, saber }`: who leads |
| `confirmation` | `confirmed` (default) or `tentative` |
| `status`, `cancelReason` | `scheduled` (default) or `canceled` |
| `anchor` | `true` keeps this day's plan in place when an earlier practice is canceled and plans move forward |
| `meet` | `{ opponent, homeAway: home/away/neutral, reportTime, busDepart, busReturn, address, details }` |
| `links` | `[{ "label", "url" }]`, web addresses only |
| `template` | Key of a template to start from. Fields of the event win over it |

### Everything a file can hold

| Field | Required | Notes |
| --- | --- | --- |
| `format` | yes | Exactly `"gl-fencing-plan"` |
| `version` | yes | `1` |
| `events` | | Practices, meets, tournaments, recovery days, holidays, team events. Matched by `key` **within the target track** |
| `themes` | | Themes to add or change, see below |
| `templates` | | Practice templates: `key`, `name`, `description`, and the same practice fields as an event, without a date. Track-only by default |
| `seasons` | | The season matching the target track's season (by name, or the only season in the file). Its `phases` replace the **target track's** breaks and closures: `{ name, startDate, endDate, focus, kind: "break" }`. Name and date changes are shared and need the explicit shared option. Other seasons in the file are skipped with a warning |
| `locations` | | Matched by `name` / `shortName`. Creating or changing shared locations needs the explicit shared option; otherwise unknown venues become text |
| `drills` | | Exercises for the library, see *The older, timed form*. Track-only by default |

### Themes

A file doesn't have to list its themes: what the exercises name is matched, or added. Use `themes` to set colors and descriptions, or to change several at once.

```json
"themes": [
  { "key": "saber-march", "weapon": "saber", "name": "Attacking on the march", "color": "#a6192e",
    "description": "Keep the threat usable as the gap changes.",
    "categories": [ { "key": "direct", "name": "Direct attack" }, { "key": "compound", "name": "Compound attack" } ] }
]
```

`weapon` is `all`, `foil`, `epee` or `saber`. `categories` are the subcategories. A theme is matched by `key`, else by name within the same weapon, and a subcategory by key, else name, within its theme. Existing ones are updated and new ones added; nothing is deleted. Themes are shared by every track and coach, so look at the check before you import.

## The older, timed form

Before December 2026 a practice was a list of timed `blocks` with steps and cues. Files like that still import, and the planning export uses this form because it holds everything that is stored. The site shows such practices in the short form. When an event has both, `exercises` wins.

**Blocks**, in order. Each needs a `title` or a `drill` key.

| Field | Notes |
| --- | --- |
| `lane` | `shared`, `foil`, `epee`, or `saber`. Use `lanes: ["foil","epee"]` for a joint group |
| `duration` | Minutes (default: the drill's typical length, else 15) |
| `start` | Elapsed minute (`35` or `"0:35"`), used for the order. Without it, a shared block waits until every weapon group is free, and a weapon block follows that weapon's previous block |
| `drill` | Key of a library exercise (from this file or an earlier import). Its text is **copied** into the practice |
| `category` | warmup, footwork, technical, tactical, bouting, lesson, conditioning, break, closing, equipment, other. A block without a theme shows under the closest one |
| `curriculum` | `{ "theme": "<key or name>", "category": "<key or name>" }` or `"Theme name / Subcategory name"`. An unknown theme is a warning here, and is not added |
| `coach`, `station`, `notes`, `privateNotes`, `allowOverlap` | Kept, and shown to coaches where the older text is shown |
| Any drill field | Replaces the drill's text for this practice only |

**Drills**: `key` and `title` (both required), `weapons` (`[]` = all), `category`, `curriculum`, `skills`, `level`, `durationMin`, `equipment`, `tags`, `objective`, `setup`, `steps`, `partnerRoles`, `rotation`, `cues`, `successCriteria`, `variations`, `summary` (the description in the short form), `sets`, `reps`, `repsNote`, `work`, `rest`, `links`, `diagram`, `coachNotes` (private).

An event can also have `equipment` (shown as *Bring*), `objectives` and `levelNotes` (folded away under *More from the coaches*), and `theme` (a line of text, used as the title when there is none). `intensity`, `targetMinutes` and `weaponSummaries` are kept but no longer shown.

`image` names a picture that is stored with the file by the command-line import (`--images <folder>`), or the id of an earlier one. The site doesn't show pictures in practices any more; use `video` or a link.

## Tracks and event identity

Every import goes into **one planning track** (the *Import* page uses the track open in that tab; the CLI requires `--track`). Imports never change the public schedule or phases — publishing is a separate, reviewed step. If the check reports any error, applying the file saves nothing (one transaction).

**Event keys → identity**, for target track *T* in season *S*:

1. an **active** event of *T* with this import key → update it;
2. else, for a UUID-shaped key, an active event of *T* whose logical id (public link id) or working-copy id equals the key → update it;
3. else **create** a new event in *T*, reusing an identity where one exists:
   - a UUID-shaped key that is a logical event of season *S* (e.g. from an export of this season) → that identity;
   - the same key used by another track's event in *S* (or by an event in Trash) → its identity. This is what makes "the same file in Track A and Track B" describe the *same* events: publishing either track's version updates one public link, never two;
   - otherwise a brand-new identity.

UUID-shaped keys are never looked up outside the target track and season, so an exported row id can't update another track or season. Uniqueness of keys is enforced per track **among active rows only**, so re-importing after clearing works even though the old rows are in Trash; the report lists keys that reuse a trashed event's identity, and restoring that trashed event later asks you to *keep both* (new identity) or *replace*. Duplicate keys within one file are an error.

**Shared resources.** By default (`updateShared` off / no `--shared`):
- library exercises (`drills`) and templates in the file are created as **track-only** copies (keyed per track); a shared one with the same key and identical content is reused unchanged;
- shared locations and season name/dates are not changed; the report lists every shared change it *would* make (“Proposed (not applied)”).

Themes are the exception: they are always shared, so new themes and subcategories are added for every track.

With the explicit shared option, those shared items are created/updated instead and listed as applied.

**Sizes.** Up to 1,500 events, 1,000 drills and 200 templates per file; a whole season is one request and one transaction. Split larger plans by date range.

## iCalendar (.ics) files

**Import → Calendar file (.ics)** converts a meet schedule (e.g. exported from a league or athletic-department calendar) into this format so you can review it before importing:

- Times are converted to the team time zone. All-day entries stay all-day.
- The type is guessed from the title ("@"/"at"/"vs" → meet; "Championship"/"Invitational" → tournament; "No school"/"holiday" → holiday). The opponent and home/away come from "vs. X" / "@ X".
- Entries are marked **tentative** by default (untick to import as confirmed), and the calendar's UID becomes the key, so re-importing an updated .ics updates the same events.
- Repeating entries import only their first occurrence (with a warning). Use *Duplicate to other dates* for the rest.

You can also give the .ics file to an AI assistant (or to the developer) and ask for a `gl-fencing-plan` file that, for example, adds bus times from a separate transportation sheet.

## Direct import from the command line (assistant or developer)

Anyone working in this repository with the production `DATABASE_URL` (for example an AI coding assistant you've asked to enter data) can import without the web page. The data still arrives as drafts in the chosen track, credited to a coach account:

```bash
npm run import -- plan.json --as you@example.com --track "Track B"                 # dry run: report only, nothing saved
npm run import -- plan.json --as you@example.com --track "2026–27 Season/Track B" --apply
npm run import -- meets.ics --as you@example.com --track <track-id> --apply        # iCal; add --confirmed or --kind tournament
npm run import -- plan.json --as you@example.com --track "Track A" --shared --apply # also update SHARED exercises/templates/venues
npm run import -- plan.json --as you@example.com --track "Track B" --replace --apply        # replace the track's plan from today on
npm run import -- plan.json --as you@example.com --track "Track B" --include-past --apply   # also change past dates
```

Without `--track` the command lists the available tracks and stops.

The database URL is a full-access credential. Share it only with people or tools you trust, and prefer the upload page when that's enough.

## Export (planning export)

Administrators can download a **planning export** in this same format (*Import* page → *Export*): one track (`/api/admin/export?track=<id>`, importable into any track for a round trip), or every season and track (`/api/admin/export`). It contains the coaches' **working copies, including private notes** (keep it private), but not the texts of Injury Care, Resources and the other pages.

Exports add a versioned extension that importers ignore:

```json
"planningExport": { "version": 2, "kind": "track" | "all", "season": "…", "track": "…", "note": "…", "workspaces": [ … ] }
```

`workspaces` (whole-app export only) lists every season with each track's phases and events. Library exercises and templates carry `"trackOnly": true` when they belong to one track. Older files without the extension (and version-1 exports) import as before.

A planning export is **not** an image of the public schedule: drafts may differ from what is published. Published history lives in the app's three **public backups** (self-contained snapshots of what students saw); see [OPERATIONS.md](OPERATIONS.md).
