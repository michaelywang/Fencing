"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { THEME_COLORS, THEME_WEAPONS, THEME_WEAPON_LABEL, nextThemeColor, type Curriculum, type CurriculumTheme, type ThemeWeapon } from "@/lib/curriculum";
import { useCurriculum } from "@/components/CurriculumContext";
import { Modal } from "@/components/coach/CoachContext";
import { SelectField, TextField } from "@/components/editor/fields";
import { Button, Notice } from "@/components/ui";
import { ColorSwatches } from "./ColorSwatches";

/** Adds a theme without leaving the page, and hands it back ready to use. */
export function NewThemeDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (theme: CurriculumTheme) => void }) {
  const { curriculum, replace } = useCurriculum();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(() => nextThemeColor(curriculum));
  const [weapon, setWeapon] = useState<ThemeWeapon>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const twin = curriculum.themes.find((t) => !t.archived && t.weapon === weapon && t.name.trim().toLowerCase() === name.trim().toLowerCase());

  async function save() {
    if (!name.trim() || busy) return;
    if (twin) return onCreated(twin);
    setBusy(true);
    setError(null);
    try {
      const { theme } = await api<{ theme: { id: string } }>("/api/curriculum/themes", { body: { name, color, weapon } });
      const { curriculum: latest } = await api<{ curriculum: Curriculum }>("/api/curriculum");
      replace(latest);
      onCreated(latest.themes.find((t) => t.id === theme.id)!);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The theme could not be added.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New theme"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void save()}>
            {busy ? "Adding…" : twin ? "Use the existing theme" : "Add theme"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Footwork" />
        <ColorSwatches label="Color" value={color} onChange={setColor} options={THEME_COLORS} />
        <SelectField label="For" value={weapon} onChange={setWeapon} options={THEME_WEAPONS.map((w) => ({ value: w, label: w === "all" ? "Everyone" : `${THEME_WEAPON_LABEL[w]} only` }))} />
        <p className="text-xs text-slate-600">You can rename it, change its color and add subcategories later under Themes.</p>
      </form>
    </Modal>
  );
}
