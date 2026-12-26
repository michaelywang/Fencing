# GL Fencing Team Hub

The one place for **Governor Livingston High School fencing** families and fencers: what is next, news, schedule, practices, results, roster, injury care, links and videos, a guide to the team and to the sport. Behind it is the coaches' season, week and practice planner (foil, épée, saber).

- **Coaches** sign in with their own email and password to plan the season, write practices as themes, exercises, sets and reps, and publish.
- **Coaches** also post updates, enter team results, keep the roster and edit every page (Resources, Injury Care, Team Guide, Team Life, Learn Fencing), from a phone if they like.
- **Students and families** use one permanent link, with no account and no cost, on any phone, tablet or laptop. The site collects nothing from them: sign-ups and polls link out to forms.

All content lives in a shared online PostgreSQL database. Routine changes (practices, meets, links, publishing) never require code changes, exports, redeploys or reposting the link.

> **Status:** hosted on Vercel + Neon (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). What changed in December 2026 is in [docs/CHANGES.md](docs/CHANGES.md).

## What's included

| Area | Highlights |
| --- | --- |
| Team hub | Home (next event, what needs a response, what's new), News, Schedule list with filters, meet pages with the four times families need and a print sheet, Results with season records, Roster by squad (private until published), Learn Fencing with drawings, Team Guide, Team Life |
| Practices | A practice is a list of exercises: name, sets, reps, an optional footnote that says what one rep is, and an optional short description and video. Exercises are filed under **color-coded themes** with optional **subcategories**. Students see a color bar and one table per theme; the *Practices* page rolls everything up by theme |
| Themes | Coaches add, rename, recolor, reorder and archive themes and subcategories; every practice follows |
| Writing a practice | Type a name, sets and reps, and press Enter for the next one. Suggestions from earlier practices, the library and the prevention page, *Same as Dec 10*, copy from another practice, templates, and a preview of what students see |
| Practice log | Every practice with drafts and private notes, ✓/✕ for what really happened, and a spreadsheet with one row per exercise. Practices from the older timed format are shown in the short form and keep their full text in the log |
| Injury Care | *Prevent*: strength and prehab exercises by body area with a tappable body map. *Recover*: get-help-first signs, a pain rule and step-by-step plans, with sources and a fixed notice to see a doctor or the athletic trainer |
| Resources | Google Classroom button (also on Home), YouTube videos that play on the page, groups of links. Coaches add each one with a single line |
| Month, week & season | Month calendar with compact cards (time, title, theme colors, draft/published for coaches), drag-and-drop moves with Undo, week side by side, season by theme and week, break bands, side-panel editing |
| Weekly planning | **Cancel practice… and move the plans forward** (anchor days, choose which plan drops), Publish week, Duplicate week, *this week by theme* |
| Official schedule | Daily and on-demand sync with the athletic department's DigitalSports schedule, including bus departure times from *Game Info*; logistics-only updates to the public schedule |
| Families | Calendar subscription (`webcal`/ICS) of the published schedule, all events or meets only |
| Appearance | Color presets (GL Scarlet & Navy default, Classic, High contrast), per-color overrides, solid or soft selected buttons |
| Exercise library | Exercises used often, by theme. Inserting one creates an editable **copy**; later library edits never change a practice |
| Templates & copying | Practice templates, duplicate to other dates, duplicate whole weeks (DST-safe), optional copying of private notes (off by default) |
| Planning tracks | Track A/B/C per season, shared by coaches; the selected track is per browser tab (URL). Faithful duplicate, create from the published schedule or from a backup, rename, reversible remove. Track-only exercises, templates and breaks. Switching flushes autosaves first |
| Publishing | Nothing public changes until you publish. Before/after review of a track vs. the public schedule; publish selected events (or a week), or replace a reviewed date range exactly (moves across the range edge handled by stable event identity); conflict detection when the live schedule changed after a track's baseline; status-only cancel; **quick logistics update** (date/time/venue/report/bus, with a student-facing notice and undo); change notes with a last-updated time |
| Clear, Trash & backups | One clear dialog (track only / published only / both, whole season or date range, optional event types), whole documents to Trash as one batch, restore items/selection/batch with conflict handling, admin-only permanent purge, **three published backup slots** per season with one-click reversible restore |
| Reliability | Autosave status, offline retry with an on-device (per-track) recovery copy, unsaved-change guard, conflict detection between coaches, revision history with restore, atomic idempotent bulk operations, monotonic versions across clear/restore |
| Accounts & security | Own email + password auth (no Google sign-in), invite links for any email domain, admin reset links, optional SMTP, secure first-run setup token, break-glass recovery, server-side authorization, CSRF and rate limiting, CSP, sanitized text, private notes never in public data |
| Data | AI-friendly JSON import into a chosen track with dry run (today-and-later by default, optional replace, new themes added as needed; shared library changes only on request), iCal (.ics) meet import, planning export (per track or all), migrations, removable demo season |

## Routes

| Who | URL | What |
| --- | --- | --- |
| Public | `/` | **Post this one in Google Classroom.** What's next, what needs a response, what's new, the next 7 days |
| Public | `/practices` | Next practice, the roll-up by theme, earlier practices |
| Public | `/injury-care`, `/injury-care/recover` | Injury prevention, and what to do about an injury |
| Public | `/resources` | Google Classroom, videos, links |
| Public | `/news`, `/news/<id>`, `/schedule`, `/roster`, `/results`, `/learn`, `/learn/<topic>`, `/guide`, `/life` | Other Team Hub pages |
| Public | `/week`, `/month`, `/season`, `/e/<id>`, `/subscribe` | Week plan, month calendar, season overview, one event's full plan, calendar subscription (`/api/public/calendar.ics`) |
| Coaches | `/login` | Sign in |
| Coaches | `/coach/calendar`, `/coach/week`, `/coach/e/<id>` | Month, week, full-page editor |
| Coaches | `/coach/drills`, `/coach/curriculum`, `/coach/log` | Exercise library, themes, practice log with spreadsheet |
| Coaches | `/coach/competitions`, `/coach/templates`, `/coach/season`, `/coach/tracks`, `/coach/publish`, `/coach/backups`, `/coach/import`, `/coach/trash`, `/coach/account` | Official meets sync, templates, season/breaks, planning tracks, publishing, published backups, import, trash, password |
| Coaches | `/coach/posts`, `/coach/pages`, `/coach/roster`, `/coach/results` | Team Hub: posts, page sections, roster, team results |
| Admins | `/coach/admin` | Coaches and invites, team settings, locations, colors, export, demo data |
| First run | `/setup` | Create the first administrator (needs `SETUP_TOKEN`; then disabled forever) |
| Recovery | `/forgot`, `/reset/<token>`, `/invite/<token>`, `/recover` | Password help, invite acceptance, break-glass recovery |
| Ops | `/api/health`, `/api/health?db=1` | Uptime checks |

## Getting started

1. **Deploy**: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) (Vercel + Neon, $0/month on their free plans).
2. **Create the head-coach account** at `/setup` with the `SETUP_TOKEN` you set in Vercel. Optionally load the fictional demo season to explore, and remove it later in Admin.
3. **Invite coaches**: *Admin → Coaches → Create invite*, then send them the link. They choose their own password.
4. **Add content**: check the themes, add the season's breaks, then practices and meets. See the [coach guide](docs/COACH_GUIDE.md), or bulk-load messy notes with an AI assistant using the [import format](docs/IMPORT_FORMAT.md) (the prompt is on the Import page).
5. **Publish** a week, then share `https://<your-site>/`.

### Having an AI assistant (or me) enter data for you

- **Practices from notes:** give the assistant the prompt from the Import page plus your notes, then upload the JSON it returns (*Import → Check file → Import*).
- **Meets from an iCal file:** upload the `.ics` on the Import page, or ask for a `gl-fencing-plan` file that adds bus and report times.
- **Have an assistant enter it directly:** with repository access and the database URL, it can run `npm run import -- <file> --as you@example.com --track "Track A" --apply` (see [IMPORT_FORMAT.md](docs/IMPORT_FORMAT.md#direct-import-from-the-command-line-assistant-or-developer)).
- Imports always arrive as **drafts**. Nothing reaches students until a coach publishes.

## Local development

```bash
docker compose up -d                 # or a local PostgreSQL 16 (see docs/OPERATIONS.md)
cp .env.example .env.local           # set SETUP_TOKEN to any 16+ character value
npm install
npm run db:migrate
npm run dev                          # http://localhost:3000/setup
```

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run build` / `npm start` | Develop / build / serve |
| `npm run db:migrate` · `npm run db:generate` | Apply / create migrations |
| `npm run db:demo:load -- you@example.com` · `npm run db:demo:remove` | Demo season |
| `npm run admin -- list \| invite-admin <email> \| reset-link <email>` | Operator CLI (account recovery) |
| `npm run import -- <file.json\|file.ics> --as <email> --track "<track>" [--apply] [--shared]` | Import planning data as drafts into a track from the command line |
| `npm test` · `npm run test:e2e` · `npm run lint` · `npm run typecheck` | Quality checks |

## Tests

| Suite | Covers |
| --- | --- |
| Unit (`tests/unit`) | Practices as exercises (short form of older practices, grouping, editing, roll-ups by theme and week), suggestions, the practice log, DST and time zones, the public projection never leaking private fields, sanitization, link safety, Team Hub rules (posts, results, roster upload, page sections), the official-schedule parser, the calendar feed, cancel-and-move steps, color presets |
| Integration on real PostgreSQL (`tests/integration`) | Exercises, themes, suggestions and page content; imports (exercises, themes added as needed, today-and-later scope, replace into one Trash batch, the example file, the older timed form); planning tracks, publishing, conflicts, backups, Trash and logistics updates; official schedule sync; cancel-and-move; posts, results, roster and page sections; accounts, invites, resets and rate limits; a populated legacy-database upgrade |
| End-to-end on a production build (`tests/e2e`, Chromium) | Setup and sign-in; writing and publishing a practice in the UI; the public pages at phone, iPad and desktop size with no sideways scrolling; an older practice simplified with Undo; suggestions, library and copy; themes and roll-ups; the practice log download; Injury Care and Resources, quick add with Undo; importing the example file; tracks, cancel-and-move, two-coach conflicts, history, Trash; API authorization (401/403/CSRF), public HTML, JSON and feeds free of private data, security headers |

All suites pass, and CI runs them on every push (`.github/workflows/ci.yml`).

## Documentation

- [docs/COACH_GUIDE.md](docs/COACH_GUIDE.md): writing a practice, themes, the practice log, Injury Care and Resources, planning tracks (A/B/C), publishing a week or a range, quick logistics updates, clearing, Trash, published backups and the three-slot limit, imports into a track, preseason and in-season walkthroughs
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, how practices and themes are stored, data model (seasons, tracks, logical events, live schedule, baselines, backups), publication and concurrency semantics, security
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): hosting, environment variables, admin bootstrap, inviting coaches, email, costs
- [docs/OPERATIONS.md](docs/OPERATIONS.md): in-app vs. database recovery, checkpoints, the tracks migration and rollback, limits, account recovery, demo data, monitoring, local setup
- [docs/IMPORT_FORMAT.md](docs/IMPORT_FORMAT.md): the JSON import format, track targeting and identity mapping, the planning-export extension, and the AI prompt

## Customizing

- **Weapon colors:** `src/app/globals.css` → the `WEAPON COLORS` block (labels: `src/lib/weapons.ts`).
- **School colors:** the same file, `--color-gl-red` / `--color-gl-blue`.
- **Team name, time zone, default start/length/locations, public welcome text:** *Admin → Team settings* (no code change).

## Known limitations

- **Backups:** Neon's free plan keeps a 6-hour restore window. Turn on the included encrypted nightly backup workflow (add two GitHub secrets) and/or use Neon Launch for 7 days. Neither is active until you configure it.
- **Email is optional and off by default.** Invite and reset links are copied by an administrator unless SMTP is configured.
- **Keyboard drag-and-drop:** to move an event without a mouse or touch, change its date on the Details tab.
- **Repeating calendar entries** in `.ics` files import only their first occurrence (with a warning).
- **No notifications** (by design for v1); updating the shared calendar is the notification.
- **Free-plan caveats:** Vercel Hobby is for non-commercial use; Neon's free database may take about a second to wake after a quiet period.
