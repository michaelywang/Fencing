/**
 * Site colors. Pure and client-safe.
 *
 * Every color in the UI is a CSS variable (see globals.css). The team can pick
 * a preset or override individual colors in Admin → Appearance; the server
 * renders the result as a small `:root { --color-… }` style block, so colors
 * change everywhere at once without a redeploy.
 */
export type ColorKey = "primary" | "accent" | "shared" | "foil" | "epee" | "saber";
export type SelectionStyle = "solid" | "soft";

export interface AppearanceSettings {
  preset?: PresetId;
  colors?: Partial<Record<ColorKey, string>>;
  /** How a selected weapon/filter button looks: filled with the color, or a soft tint with a colored outline. */
  selection?: SelectionStyle;
}

export type PresetId = "gl" | "classic" | "contrast";

export interface Palette {
  colors: Record<ColorKey, string>;
  selection: SelectionStyle;
}

export const COLOR_LABEL: Record<ColorKey, string> = {
  primary: "School navy (headers, buttons)",
  accent: "School scarlet (highlights)",
  shared: "Shared / everyone",
  foil: "Foil",
  epee: "Épée",
  saber: "Saber",
};

/**
 * Presets. "GL Scarlet & Navy" is the default: school navy and scarlet with
 * calm, distinct weapon colors (no yellow backgrounds behind long text).
 */
export const PRESETS: Record<PresetId, { label: string; description: string; palette: Palette }> = {
  gl: {
    label: "GL Scarlet & Navy (recommended)",
    description: "Navy and scarlet school colors; foil blue, épée green, saber scarlet.",
    palette: {
      colors: { primary: "#1d3a6e", accent: "#a6192e", shared: "#4b5563", foil: "#1f4f99", epee: "#2f7a3a", saber: "#a6192e" },
      selection: "solid",
    },
  },
  classic: {
    label: "Classic",
    description: "The original look: amber foil, green épée, violet saber.",
    palette: {
      colors: { primary: "#1d3a6e", accent: "#8a1c2b", shared: "#475569", foil: "#b45309", epee: "#047857", saber: "#6d28d9" },
      selection: "solid",
    },
  },
  contrast: {
    label: "High contrast",
    description: "Darker colors for bright gyms and projectors.",
    palette: {
      colors: { primary: "#0b1f44", accent: "#8b0000", shared: "#1f2937", foil: "#0b3d91", epee: "#14532d", saber: "#7f1d1d" },
      selection: "solid",
    },
  },
};

export const DEFAULT_PRESET: PresetId = "gl";

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHexColor = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

/** Effective palette = preset + valid overrides. */
export function resolvePalette(a: AppearanceSettings | null | undefined): Palette {
  const preset = a?.preset && PRESETS[a.preset] ? a.preset : DEFAULT_PRESET;
  const base = PRESETS[preset].palette;
  const colors = { ...base.colors };
  for (const [k, v] of Object.entries(a?.colors ?? {})) {
    if (k in colors && isHexColor(v)) colors[k as ColorKey] = v.toLowerCase();
  }
  return { colors, selection: a?.selection === "soft" || a?.selection === "solid" ? a.selection : base.selection };
}

/** Validates/cleans settings coming from a form. */
export function cleanAppearance(input: unknown): AppearanceSettings {
  const o = (input ?? {}) as Record<string, unknown>;
  const preset = typeof o.preset === "string" && o.preset in PRESETS ? (o.preset as PresetId) : DEFAULT_PRESET;
  const colors: Partial<Record<ColorKey, string>> = {};
  const raw = (o.colors ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(COLOR_LABEL) as ColorKey[]) if (isHexColor(raw[k])) colors[k] = (raw[k] as string).toLowerCase();
  const selection: SelectionStyle = o.selection === "soft" ? "soft" : "solid";
  return { preset, colors, selection };
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("")}`;
}
/** Mix a color with white (t>0) or black (t<0). */
export function shade(hex: string, t: number): string {
  const [r, g, b] = hexToRgb(hex);
  const target = t >= 0 ? 255 : 0;
  const k = Math.abs(t);
  return rgbToHex([r + (target - r) * k, g + (target - g) * k, b + (target - b) * k]);
}

/** WCAG relative luminance → pick black or white text for a background. */
export function readableOn(hex: string): "#ffffff" | "#111827" {
  const lin = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const contrastWhite = 1.05 / (L + 0.05);
  const contrastBlack = (L + 0.05) / 0.05;
  return contrastWhite >= contrastBlack ? "#ffffff" : "#111827";
}

/** The design tokens (CSS variables) for a palette. */
export function paletteVars(p: Palette): Record<string, string> {
  const c = p.colors;
  const out: Record<string, string> = {};
  for (const name of ["shared", "foil", "epee", "saber"] as const) {
    const base = c[name];
    out[`--color-${name}`] = base;
    out[`--color-${name}-soft`] = shade(base, 0.9);
    out[`--color-${name}-ink`] = shade(base, -0.45);
    out[`--color-${name}-on`] = readableOn(base);
  }
  out["--color-gl-blue"] = c.primary;
  out["--color-gl-blue-dark"] = shade(c.primary, -0.3);
  out["--color-gl-blue-soft"] = shade(c.primary, 0.9);
  out["--color-gl-red"] = c.accent;
  out["--color-gl-red-dark"] = shade(c.accent, -0.25);
  out["--color-gl-red-soft"] = shade(c.accent, 0.92);
  return out;
}

/** Selected weapon buttons as a soft tint with a colored outline (instead of a solid fill). */
const SOFT_SELECTION =
  ".weapon-chip.weapon-chip[aria-pressed=\"true\"]{background:color-mix(in srgb,var(--chip) 14%,white);color:color-mix(in srgb,var(--chip) 80%,black);box-shadow:inset 0 0 0 1px var(--chip)}";

/** CSS that overrides the design tokens declared in globals.css. */
export function paletteCss(p: Palette): string {
  const vars = Object.entries(paletteVars(p))
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  return `:root:root{${vars}}${p.selection === "soft" ? SOFT_SELECTION : ""}`;
}
