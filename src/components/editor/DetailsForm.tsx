"use client";

import { useState } from "react";
import { EVENT_KINDS, EVENT_KIND_LABEL, HOME_AWAY, HOME_AWAY_LABEL, PLAN_KINDS } from "@/lib/constants";
import { addMinutesToTime } from "@/lib/dates";
import type { EventDoc, MeetDetails } from "@/lib/schemas";
import { WEAPONS, WEAPON_LABEL } from "@/lib/weapons";
import { useCoach } from "@/components/coach/CoachContext";
import { cx } from "@/components/ui";
import { FieldLabel, LinesField, SelectField, TextArea, TextField, TimeField, CheckboxField } from "./fields";
import { LinksEditor } from "./LinksEditor";

type Update = (fn: (d: EventDoc) => EventDoc) => void;

const emptyMeet = (): NonNullable<MeetDetails> => ({
  opponent: "",
  homeAway: null,
  reportTime: null,
  busDepart: null,
  busReturn: null,
  address: "",
  details: "",
  teams: "both",
  officialNotes: "",
  officialUrl: null,
});

export function DetailsForm({ doc, update }: { doc: EventDoc; update: Update }) {
  const { locations, coachNames } = useCoach();
  const set = <K extends keyof EventDoc>(key: K, value: EventDoc[K]) => update((d) => ({ ...d, [key]: value }));
  const isCompetition = doc.kind === "meet" || doc.kind === "tournament";
  const meet = doc.meet ?? emptyMeet();
  const setMeet = (patch: Partial<NonNullable<MeetDetails>>) => update((d) => ({ ...d, meet: { ...(d.meet ?? emptyMeet()), ...patch } }));
  const activeLocations = locations.filter((l) => !l.archivedAt || l.id === doc.locationId);

  return (
    <div className="space-y-4">
      <datalist id="coach-names">
        {coachNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Type" value={doc.kind} onChange={(v) => set("kind", v)} options={EVENT_KINDS.map((k) => ({ value: k, label: EVENT_KIND_LABEL[k] }))} />
        <TextField label="Title" value={doc.title} onChange={(v) => set("title", v)} placeholder={isCompetition ? "e.g. Meet vs. Opponent HS" : "e.g. Practice"} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <TextField label="Date" type="date" value={doc.date} onChange={(v) => v && set("date", v)} />
        <TimeField
          label="Start"
          value={doc.startTime}
          onChange={(v) =>
            update((d) => ({
              ...d,
              startTime: v,
              endTime: v && !d.endTime && (d.kind === "practice" || d.kind === "recovery") ? addMinutesToTime(v, d.targetMinutes) : v ? d.endTime : null,
            }))
          }
        />
        <TimeField label="End" value={doc.endTime} onChange={(v) => set("endTime", v)} />
        <fieldset>
          <legend className="mb-0.5 text-xs font-semibold text-slate-700">Status</legend>
          <div className="flex gap-1">
            {(["confirmed", "tentative"] as const).map((c) => (
              <label key={c} className={cx("touch-target flex flex-1 items-center justify-center rounded-md border px-2 py-1.5 text-sm", doc.confirmation === c ? "border-gl-blue bg-gl-blue-soft font-semibold" : "border-slate-300 bg-white")}>
                <input type="radio" className="sr-only" name="confirmation" checked={doc.confirmation === c} onChange={() => set("confirmation", c)} />
                {c === "confirmed" ? "Confirmed" : "Tentative"}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Location"
          value={doc.locationId ?? ""}
          onChange={(v) => set("locationId", v || null)}
          options={[{ value: "", label: "Other / away venue (type below)" }, ...activeLocations.map((l) => ({ value: l.id, label: l.name }))]}
        />
        {!doc.locationId ? <TextField label="Venue / address" value={doc.locationNote} onChange={(v) => set("locationNote", v)} placeholder="Away school name and address" /> : null}
      </div>
      {doc.kind === "practice" || doc.kind === "recovery" ? (
        <CheckboxField
          label={<span className="font-semibold">📌 Anchor day</span>}
          hint="Keep this practice on this date when an earlier one is canceled and plans move forward (e.g. bouting before a meet)."
          checked={doc.anchor}
          onChange={(v) => set("anchor", v)}
        />
      ) : null}

      {isCompetition || doc.meet ? (
        <fieldset className="space-y-3 rounded-lg border border-gl-red/30 bg-gl-red-soft/50 p-3">
          <legend className="px-1 text-sm font-bold text-gl-red-dark">Competition logistics</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Opponent(s)" value={meet.opponent} onChange={(v) => setMeet({ opponent: v })} />
            <SelectField
              label="Home / away"
              value={meet.homeAway ?? ""}
              onChange={(v) => setMeet({ homeAway: (v || null) as typeof meet.homeAway })}
              options={[{ value: "", label: "—" }, ...HOME_AWAY.map((h) => ({ value: h, label: HOME_AWAY_LABEL[h] }))]}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <TimeField label="Report time" value={meet.reportTime} onChange={(v) => setMeet({ reportTime: v })} />
            <TimeField label="Bus departs" value={meet.busDepart} onChange={(v) => setMeet({ busDepart: v })} />
            <TimeField label="Bus returns" value={meet.busReturn} onChange={(v) => setMeet({ busReturn: v })} />
          </div>
          <TextField label="Venue address" value={meet.address} onChange={(v) => setMeet({ address: v })} />
          <TextArea label="Details for fencers" hint="(public)" rows={2} value={meet.details} onChange={(v) => setMeet({ details: v })} />
        </fieldset>
      ) : (
        <button type="button" className="text-sm font-semibold text-gl-blue underline" onClick={() => setMeet({})}>
          + Add bus / report times
        </button>
      )}

      {/* For a practice this is on the Exercises tab. */}
      {!PLAN_KINDS.includes(doc.kind) ? <TextField label="Focus" hint="(optional, shown under the title)" value={doc.theme} onChange={(v) => set("theme", v)} /> : null}
      <TextArea label="Announcement" hint="(public, shown at the top)" rows={3} value={doc.announcement} onChange={(v) => set("announcement", v)} placeholder="e.g. Bring full uniform and a water bottle." />
      <LinesField label="What to bring" value={doc.equipment} onChange={(v) => set("equipment", v)} rows={2} />
      <LinksEditor links={doc.links} onChange={(v) => set("links", v)} />
      <OlderDetails doc={doc} set={set} />
    </div>
  );
}

/** Fields of the longer practice format. Shown only where they still hold text, so it can be changed or cleared. */
function OlderDetails({ doc, set }: { doc: EventDoc; set: <K extends keyof EventDoc>(key: K, value: EventDoc[K]) => void }) {
  const has = doc.objectives.length > 0 || Object.values(doc.levelNotes).some(Boolean) || Object.values(doc.coachAssignments).some(Boolean);
  // Stays while the form is open, so clearing the last field doesn't make it disappear mid-edit.
  const [shown] = useState(has);
  if (!shown && !has) return null;
  return (
    <details className="rounded-lg border border-slate-200 px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">More from the older format: objectives, who leads, notes by level</summary>
      <div className="mt-2 space-y-3">
        <p className="text-xs text-slate-600">Students find this under “More from the coaches”. Clear what you no longer need.</p>
        <LinesField label="Objectives" value={doc.objectives} onChange={(v) => set("objectives", v)} rows={3} />
        <div className="grid gap-2 sm:grid-cols-4">
          {(["shared", ...WEAPONS] as const).map((k) => (
            <TextField key={k} label={k === "shared" ? "Lead coach" : `${WEAPON_LABEL[k]} coach`} value={doc.coachAssignments[k]} onChange={(v) => set("coachAssignments", { ...doc.coachAssignments, [k]: v })} list="coach-names" />
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextArea label="Newer fencers" rows={2} value={doc.levelNotes.beginner} onChange={(v) => set("levelNotes", { ...doc.levelNotes, beginner: v })} />
          <TextArea label="Experienced fencers" rows={2} value={doc.levelNotes.experienced} onChange={(v) => set("levelNotes", { ...doc.levelNotes, experienced: v })} />
        </div>
      </div>
    </details>
  );
}

export function NotesForm({ doc, update }: { doc: EventDoc; update: Update }) {
  return (
    <div className="space-y-4">
      <p className="rounded-md border border-dashed border-slate-400 bg-slate-50 px-3 py-2 text-sm text-slate-700">
        🔒 Everything on this tab is <strong>private to coaches</strong>. It is never published, and it is only copied to templates if you choose to. Leave medical details about students out of this site.
      </p>
      <TextArea label="Before practice: coaching notes" priv rows={6} value={doc.privateNotes} onChange={(v) => update((d) => ({ ...d, privateNotes: v }))} />
      <div>
        <FieldLabel htmlFor="completed-notes" priv>
          After practice: what actually happened
        </FieldLabel>
        <textarea
          id="completed-notes"
          rows={6}
          className="block w-full rounded-md border border-dashed border-slate-500 bg-slate-50 px-2.5 py-1.5 text-sm"
          value={doc.completedNotes}
          onChange={(e) => update((d) => ({ ...d, completedNotes: e.target.value }))}
          placeholder="After practice: what worked, what to repeat, what to change next time."
        />
      </div>
    </div>
  );
}
