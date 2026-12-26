/** A small set of themes for unit tests. */
import type { Curriculum, CurriculumTheme, ThemeWeapon } from "@/lib/curriculum";

const theme = (id: string, weapon: ThemeWeapon, key: string, name: string, sortOrder: number, categories: Array<[id: string, name: string]> = [], archived = false): CurriculumTheme => ({
  id,
  weapon,
  key,
  name,
  description: `${name} in a line.`,
  color: "#334155",
  sortOrder,
  archived,
  categories: categories.map(([cid, cname], i) => ({ id: cid, themeId: id, key: cname.toLowerCase().replaceAll(" ", "-"), name: cname, description: "", sortOrder: i, archived: false })),
});

export const curriculum: Curriculum = {
  themes: [
    theme("t-warm", "all", "warm-up", "Getting warm", 0),
    theme("t-foot", "all", "footwork-distance", "Footwork", 1, [["c-rhythm", "Rhythm"], ["c-lunge", "Lunge"]]),
    theme("t-blade", "all", "blade-work", "Blade work", 2, [["c-parry", "Parry and riposte"]]),
    theme("t-injury", "all", "injury-prevention", "Injury prevention", 6),
    theme("t-march", "saber", "march", "Attacking on the march", 1, [["c-compound", "Compound attack"]]),
    theme("t-old", "all", "old-theme", "Old theme", 9, [], true),
  ],
};
