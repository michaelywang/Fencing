import { paletteCss, resolvePalette, type AppearanceSettings } from "@/lib/appearance";

/**
 * The team's chosen colors (Admin → Appearance), rendered as CSS variables that
 * override the defaults in globals.css. Server component: no client JavaScript.
 */
export function AppearanceStyle({ appearance }: { appearance: AppearanceSettings | null | undefined }) {
  const palette = resolvePalette(appearance);
  return (
    <style
      // Only validated hex colors reach this string (see lib/appearance.ts).
      dangerouslySetInnerHTML={{ __html: paletteCss(palette) }}
      data-selection={palette.selection}
    />
  );
}
