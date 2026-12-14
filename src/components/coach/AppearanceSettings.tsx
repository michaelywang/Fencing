"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { api, ApiError } from "@/lib/api-client";
import { COLOR_LABEL, PRESETS, isHexColor, paletteVars, resolvePalette, type AppearanceSettings, type ColorKey, type PresetId, type SelectionStyle } from "@/lib/appearance";
import { Button, Notice, Spinner, cx, inputClass } from "@/components/ui";
import { LANE_CLASSES } from "@/lib/weapons";
import { useToast } from "./CoachContext";

const KEYS = Object.keys(COLOR_LABEL) as ColorKey[];

/**
 * Admin → Appearance: pick a preset, optionally change single colors, and
 * choose how a selected weapon button looks. The preview uses the same CSS
 * variables as the site, so what you see is what everyone gets after saving.
 */
export function AppearanceSettingsSection() {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState<AppearanceSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ settings: { appearance?: AppearanceSettings } }>("/api/admin/settings")
      .then((r) => setValue(r.settings.appearance ?? {}))
      .catch(() => setError("Could not load the current colors."));
  }, []);

  const palette = useMemo(() => resolvePalette(value), [value]);
  const vars = useMemo(() => paletteVars(palette) as CSSProperties, [palette]);
  if (!value) return error ? <Notice tone="error">{error}</Notice> : <Spinner label="Loading colors" />;

  const preset: PresetId = value.preset && PRESETS[value.preset] ? value.preset : "gl";
  const setColor = (k: ColorKey, hex: string | null) => {
    const colors = { ...(value.colors ?? {}) };
    if (hex && isHexColor(hex) && hex.toLowerCase() !== PRESETS[preset].palette.colors[k]) colors[k] = hex.toLowerCase();
    else delete colors[k];
    setValue({ ...value, colors });
  };

  async function save(next: AppearanceSettings) {
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/appearance", { method: "PUT", body: next });
      toast({ message: "Colors saved — every page uses them now.", tone: "success" });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save the colors.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-3" aria-labelledby="appearance-h" data-testid="appearance-settings">
      <div>
        <h2 id="appearance-h" className="text-lg font-bold text-slate-900">Appearance</h2>
        <p className="text-sm text-slate-600">Colors for the whole site (coach and student pages). Start from a preset, then change any single color.</p>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <fieldset>
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Preset</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(PRESETS) as PresetId[]).map((id) => {
            const p = PRESETS[id];
            const on = preset === id;
            return (
              <label key={id} className={cx("flex cursor-pointer flex-col gap-1.5 rounded-lg border p-2.5", on ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200 hover:bg-slate-50")}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="preset" checked={on} onChange={() => setValue({ preset: id, colors: {}, selection: value.selection })} />
                  <span className="text-sm font-semibold text-slate-900">{p.label}</span>
                </span>
                <span className="flex gap-1" aria-hidden>
                  {KEYS.map((k) => (
                    <span key={k} className="h-5 flex-1 rounded" style={{ background: p.palette.colors[k] }} />
                  ))}
                </span>
                <span className="text-xs text-slate-600">{p.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Colors</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {KEYS.map((k) => {
            const changed = !!value.colors?.[k];
            return (
              <div key={k} className="flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1.5">
                <input type="color" aria-label={COLOR_LABEL[k]} value={palette.colors[k]} onChange={(e) => setColor(k, e.target.value)} className="h-8 w-10 shrink-0 cursor-pointer rounded border border-slate-300 bg-white" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">{COLOR_LABEL[k]}</span>
                  <input
                    aria-label={`${COLOR_LABEL[k]} hex`}
                    className={cx(inputClass, "mt-0.5 h-7 w-28 px-1.5 py-0.5 font-mono text-xs")}
                    defaultValue={palette.colors[k]}
                    key={palette.colors[k]}
                    onBlur={(e) => isHexColor(e.target.value) && setColor(k, e.target.value)}
                  />
                </span>
                {changed ? (
                  <button type="button" className="text-xs font-semibold text-slate-600 underline" onClick={() => setColor(k, null)}>
                    Reset
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Selected weapon buttons</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["solid", "Solid fill", "The selected button is filled with its color."],
              ["soft", "Soft tint + outline", "Lighter: a pale tint with a colored outline."],
            ] as Array<[SelectionStyle, string, string]>
          ).map(([v, label, hint]) => (
            <label key={v} className={cx("flex max-w-xs cursor-pointer items-start gap-2 rounded-lg border p-2", palette.selection === v ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200")}>
              <input type="radio" name="selection" className="mt-1" checked={palette.selection === v} onChange={() => setValue({ ...value, selection: v })} />
              <span>
                <span className="block text-sm font-semibold text-slate-900">{label}</span>
                <span className="block text-xs text-slate-600">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Preview</p>
        <Preview vars={vars} selection={palette.selection} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy} onClick={() => void save(value)}>
          {busy ? "Saving…" : "Save colors"}
        </Button>
        <Button disabled={busy} onClick={() => { const v = { preset: "gl" as const, colors: {}, selection: "solid" as const }; setValue(v); void save(v); }}>
          Back to GL Scarlet &amp; Navy
        </Button>
      </div>
    </section>
  );
}

function Preview({ vars, selection }: { vars: CSSProperties; selection: SelectionStyle }) {
  const [pressed, setPressed] = useState<"all" | "foil" | "epee" | "saber">("foil");
  return (
    <div style={vars} data-selection={selection} className="overflow-hidden rounded-lg border border-slate-200" aria-label="Color preview">
      <div className="bg-gl-blue px-3 py-2 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">Governor Livingston Fencing</p>
        <p className="text-base font-bold">Practice · Blade contact</p>
      </div>
      <div className="h-1 bg-gl-red" />
      <div className="space-y-2 bg-slate-50 p-3">
        <div role="group" aria-label="Preview weapon" className="inline-flex flex-wrap gap-1">
          {(["all", "foil", "epee", "saber"] as const).map((w) => (
            <button key={w} type="button" aria-pressed={pressed === w} onClick={() => setPressed(w)} className={cx("weapon-chip h-8 px-3 text-sm", `weapon-chip-${w}`)}>
              {w === "all" ? "All" : w === "foil" ? "Foil" : w === "epee" ? "Épée" : "Saber"}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {(["foil", "epee", "saber"] as const).map((w) => (
            <div key={w} className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <p className={cx("px-2 py-1 text-xs font-bold", LANE_CLASSES[w].solid)}>{w === "foil" ? "Foil" : w === "epee" ? "Épée" : "Saber"} · Coach Lee</p>
              <div className={cx("px-2 py-1.5 text-xs", LANE_CLASSES[w].soft)}>
                <p className={cx("font-bold", LANE_CLASSES[w].ink)}>Beat 4 → straight finish</p>
                <p className="text-slate-700">3 × 5 each side · 30 s on / 15 s off</p>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-gl-blue px-2 py-1 text-xs font-semibold text-white">Primary button</span>
          <span className="rounded bg-gl-red px-2 py-1 text-xs font-semibold text-white">Highlight</span>
          <span className={cx("rounded px-2 py-1 text-xs font-semibold", LANE_CLASSES.shared.solid)}>Everyone</span>
        </div>
      </div>
    </div>
  );
}
