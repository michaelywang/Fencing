# Changes: practices as sets and reps, Injury Care, Resources (December 2026)

Every earlier address still works. No stored practice was rewritten.

**Practices**

- A practice is a list of exercises. Each one has a **theme**, an optional **subcategory**, a **name**, an optional one-line **description**, **sets**, **reps** and an optional **footnote** that says what one rep is ("1 rep = the width of the gym, once for each partner").
- Students see one color bar for the night and one colored section per theme. Home and the week, month and season views carry the same colors.
- Practices from the older, timed format show in the same short form. Coaches still have the longer text, and *simplify this practice* turns one into the new form (with Undo).
- Minutes, intensity, steps, cues, drawings and curriculum levels are no longer shown or asked for. One count is used everywhere: exercises per theme.
- New public page **Practices**: what the team worked on, by theme, subcategory and week.

**For coaches**

- The editor asks for a name, sets and reps, and *Enter* moves on to the next exercise. While you type it offers exercises the team already has, with their sets, reps and footnote. A whole theme, or a whole practice, can be copied from an earlier night.
- **Themes**: rename, recolor, reorder, add and archive themes and subcategories. Every practice follows, past ones too. Eight themes for everyone are filled in to start with, next to the ones for a single weapon.
- **Practice log**: every practice of the season on one page, with a spreadsheet download that keeps the whole text of the older format.
- *Drills* is now **Exercises**, in the same short form.
- The import file has a short `exercises` list for each practice, and the AI prompt fills in the team's own themes. Older files still work. See [IMPORT_FORMAT.md](IMPORT_FORMAT.md).

**Injury Care** (new)

- *Prevent*: strength and prehab exercises for ankles and feet, knees, hips and thighs, core and back, and shoulder and arm, opened from a drawing of the body, plus a ten-minute set.
- *Recover*: what to do first, when to see a doctor, and step-by-step plans for the most common injuries. A note on every page says that this is general information and sends students to a doctor or the school's athletic trainer.
- All of it is edited under Coach → *Pages*. Prevention exercises are also offered while planning a practice.

**Resources** (new)

- A page of its own for Google Classroom, videos and other links. The Google Classroom address is saved once and used on Home and Resources. Coach → *Pages* adds a link or a YouTube video in one line, with Undo.
- `/results?tab=resources` now leads to `/resources`.

**Fixed**

- Moving, archiving or restoring a theme reset its color and description.

**Database**: migrations `0006` and `0007`, additions only. See [OPERATIONS.md](OPERATIONS.md).

# Changes: Team Hub (December 2026)

The team calendar is now the **GL Fencing Team Hub**. Every earlier address still works, and so does everything in the planner.

- **New public pages:** Home, News, Schedule (list, week, month, season), Roster, Results with Resources, Learn Fencing (11 topics with drawings), Team Guide and Team Life.
- **Home** leads with the next event. The full practice plan moved to the practice's own page.
- **Meet pages** show Report, Bus leaves, Start and Back at GL first, say "Not posted yet" when a time is missing, and print as one page. Intensity is no longer shown on public meets, and official all-capitals titles appear in normal case (the stored titles and the calendar feed are unchanged).
- The event type *Other* is now called **Team event** (label only).
- **New coach pages:** Posts, Pages, Roster and Results, plus *Needs attention* on Meets.
- `/api/health` reports the running commit. The security policy allows one frame address, `www.youtube-nocookie.com`, for videos after a tap.
- Database: migrations `0004` and `0005`, additions only. See [OPERATIONS.md](OPERATIONS.md).

# Changes — December 2026

What changed in this round, by request, and the additional changes made on our own judgment (marked **extra**). Details: [COACH_GUIDE.md](COACH_GUIDE.md) (how to use it), [IMPORT_FORMAT.md](IMPORT_FORMAT.md), [ARCHITECTURE.md](ARCHITECTURE.md), [OPERATIONS.md](OPERATIONS.md).

Accounts, passwords, the public link and every existing `/e/<id>` link are unchanged. The database upgrade is migration `0003_curriculum` (adds tables and columns; changes no existing event).

## 1. Official competition schedule and bus times

- *Meets* page: the official athletic-department schedule (DigitalSports team page) next to the team calendar, including the **bus departure** from each event's *Game Info → Transportation Arrangements*.
- Checked **automatically every day** (Vercel Cron) and with **Check official schedule now**. Each run shows exactly what changed.
- Official values win for logistics (date, time, venue, home/away, opponent, boys/girls, canceled/postponed, bus); a coach's own additions are kept. Boys and girls are assumed unless the listing says otherwise.
- Updates reach every track; for published meets they go live at once with a short *Updated* notice (never unfinished practice edits). New meets are published automatically (switchable).

## 2 & 4. Themes, categories and progress

- Curriculum **themes per weapon** (plus all-weapon themes such as footwork and conditioning) with **categories** — e.g. saber *Attacking on the march* → *Direct / Compound / Beat attack*. A sample curriculum for all three weapons is included (the foil themes from the season notes); everything is editable on the *Themes* page, and imports can create or update themes.
- Every drill and practice block can be mapped to a theme/category (with suggestions from its wording, and bulk *Suggest themes for unfiled drills*).
- **Drill counts, not points**: each drill counts once. *This week by theme* (week), the month panel and the season page show bars per theme grouped by weapon, done vs. planned, an All/Foil/Épée/Saber switch and a tally. The season page adds **levels** (Introduced → Practicing → Reinforced → Competition-ready) and a week-by-week heat map to spot gaps and over-concentration. Students see the same from published practices.

## 3. The practice page (students)

- Navy header with date, time, length and venue; a **timeline bar** of the whole practice; theme chips with counts.
- Each activity is a **color-coded card** (by type) with its time, minutes, who it's for, theme, **sets × reps** chip, a one-line summary, short steps, cues, a **text drawing** and/or a **picture** — all visible without clicking *Show instructions*.
- Parallel weapon drills appear as **side-by-side squad panels** (Foil / Épée / Saber); identical drills for every squad fold into one card. *My weapon* shows only one squad.
- Pictures can be uploaded with an import and linked to drills by file name, key or title.

## 5. Cancel a practice and move the plans

- **Cancel practice…** on each week card (and in the editor). Choose to move the following plans forward or not, see **Now vs. After** for every day up to the next meet, keep anchor/pre-meet/logged days in place, and **pick which plan drops out**. Publish now, publish only the cancellation, or keep it private.
- **📌 Anchor day** toggle on practices.

## 6. Imports change the future; the past is anchored

- Imports change **today and later** by default; past and logged practices are kept exactly as they happened unless the coach ticks *Include past dates* (with a confirmation).
- *Replace this track's plan* (default) moves practices the new file no longer contains to Trash as one restorable batch; *Add and update only* is the alternative.
- Editing a past practice needs no import: past days open in **log mode** (*Done / Skipped* per drill, completed notes).

## 7. Colors

- *Admin & colors → Appearance*: presets **GL Scarlet & Navy** (new default: navy, scarlet, foil blue, épée green, saber scarlet), **Classic** (the old amber/green/violet) and **High contrast**; change any single color; selected weapon buttons as **solid** or **soft tint + outline**; live preview; applies to coach and student pages.
- The heavy yellow is gone from the defaults (foil text panels were hard to read).

## 8. Breaks instead of focus phases

- The season's old focus phases (“Reliable first action”, “Initiative, blade control and role change”, …) are hidden everywhere; **themes replace them**. Only breaks and closures (winter recess, holidays, facility closures) appear as bands.
- *Season → Breaks & closures* edits them (name, dates, optional note for students, *Publish breaks*). Old phases can be turned into breaks or moved to Trash.

## 9. Simpler editing

- **Navigation**: seven everyday links (*Week, Month, Season, Drills, Themes, Meets, Publish*) and a **More** menu for the occasional tools; on phones a compact grid menu. The links now show on iPad widths too.
- **Week cards** are clean summaries (time, type, status, title, intensity, minutes per weapon, *Cancel practice…*); the inline theme/intensity inputs are gone — click to edit. Canceled days show their reason.
- **Block / drill editor**: essentials first — theme & category, sets/reps/work/rest, *In one line*, *How* (steps), *Cues*, *Drawing (text diagram)* with stick-figure/strip snippets, *Picture*. Objective, setup, partners, rotation, success criteria, variations and links moved under *More details*.
- **Drill library** as cards: theme color bar, sets × reps chip, one-liner, picture; filter by weapon/theme.
- Sets × reps show as a short bold chip; long timing text is a quiet single line (no more heavy black boxes).

## 10. Extras (our judgment)

- **extra — Calendar subscription for families**: *📅 Add to your calendar* (footer of every public page) → `/subscribe` with one-tap iPhone subscription and Google/Outlook instructions. Two feeds: everything, or meets only. Built from published events only; cancellations and bus/time changes update on phones automatically.
- **extra — Centered dialogs**: dialogs were drawn in the top-left corner and ignored their wide size; fixed.
- **extra — AI prompt and example file** ask for short, workout-style drills mapped to themes, break-only phases and anchor days.
- **extra — Practice timeline labels** no longer overflow their segments.
- **extra — Import report** lists kept past events, removals, theme changes and linked/missing pictures.
- **extra — Security coverage**: the new admin endpoint and the calendar feed are in the automated security tests (anonymous 401, non-admin 403, no private text in the feed).
- **extra — Browser tests for the new flows**: filing a drill under a theme (week tally, weapon filter, public chip), canceling a practice and moving plans with a chosen plan to drop, and team colors reaching the public site run on every push, alongside the existing suites.

## Known limitations

- The official schedule parser depends on the DigitalSports/LeagueMinder page layout; if it changes, the check reports an error and changes nothing until the parser is updated.
- Drill counts treat every drill equally (as requested); weighting can be added later.
- Calendar apps refresh subscribed calendars on their own schedule (Google can take up to a day).
- Pictures are stored in the database (3 MB each); a very large picture library would be better in object storage.
