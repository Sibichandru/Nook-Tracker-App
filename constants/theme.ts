/**
 * Design tokens for Tuckaway.
 *
 * Colours: read them through `useTheme()` (lib/theme.tsx), which picks the
 * palette and accent for the active light/dark scheme. Fonts, sizes, spacing
 * and radii are scheme-free: `THEME.font.display`, `THEME.radius.md`, …
 *
 * Contrast targets (checked by lib/domain/__smoke__/themeSmoke.ts):
 * text ≥ 4.5:1, non-text UI ≥ 3:1, in both schemes.
 */

/** Text/icon colour on an accent `fill` (and on IconCircle's solid fill). */
export const ON_FILL = "#FFFFFF";

/**
 * Per accent:
 * - base: brand colour for non-text marks (chart bars, dots, toggle track)
 * - fill: solid background that carries `ON_FILL` text (≥ 4.5:1) and stays
 *   ≥ 3:1 against the light and dark surface. Teal/coral/amber: base mixed
 *   toward deep; indigo: base; plum: a lighter base so it shows on dark.
 * - deep: accent text on light surfaces
 * - soft / softDark: tint behind accent marks, light / dark scheme
 * - inkDark: accent text on dark surfaces
 */
export const ACCENTS = {
  teal: { base: "#0F9D8C", deep: "#0B6F64", soft: "#D5F0EB", name: "Teal", fill: "#0D8376", softDark: "#143C36", inkDark: "#0F9D8C" },
  indigo: { base: "#5457E8", deep: "#3A3CBF", soft: "#E4E4FB", name: "Indigo", fill: "#5457E8", softDark: "#262A4D", inkDark: "#7B7EED" },
  coral: { base: "#E56A4F", deep: "#B4482E", soft: "#FCE4DC", name: "Coral", fill: "#C25238", softDark: "#4A2F27", inkDark: "#E56A4F" },
  amber: { base: "#C78A1A", deep: "#8E6110", soft: "#F7E9C8", name: "Amber", fill: "#9C6B12", softDark: "#423719", inkDark: "#C78A1A" },
  plum: { base: "#8A3D7A", deep: "#5F2855", soft: "#F0DAEA", name: "Plum", fill: "#9D488C", softDark: "#332431", inkDark: "#AE79A3" },
} as const;

/** The accent as components see it for one scheme (what `useTheme().accent` returns). */
export function accentFor(key: keyof typeof ACCENTS, scheme: "light" | "dark") {
  const a = ACCENTS[key];
  const dark = scheme === "dark";
  return {
    name: a.name,
    base: a.base,
    deep: a.deep,
    fill: a.fill,
    onFill: ON_FILL,
    soft: dark ? a.softDark : a.soft,
    /** Accent-coloured text or small icon on bg/surface. */
    ink: dark ? a.inkDark : a.deep,
  };
}

/** Colours offered for categories (AddCategorySheet). */
export const CATEGORY_COLORS: readonly string[] = [
  ACCENTS.teal.base,
  ACCENTS.indigo.base,
  ACCENTS.coral.base,
  ACCENTS.amber.base,
  ACCENTS.plum.base,
  "#E07A5F",
  "#4E8098",
  "#9B6BCF",
  "#3C9D8E",
  "#D36FA2",
];

/** `#RGB` / `#RRGGBB` plus alpha 0–1 → `#RRGGBBAA`. Other strings come back unchanged. */
export function withAlpha(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const rgb = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `#${rgb}${a.toString(16).padStart(2, "0")}`;
}

export const THEME = {
  /** Families loaded in app/_layout.tsx. */
  font: {
    display: "DMSerifDisplay_400Regular",
    body: "Inter_400Regular",
    medium: "Inter_500Medium",
    semibold: "Inter_600SemiBold",
    bold: "Inter_700Bold",
  },
  fontSize: { xs: 11, sm: 12, md: 13, lg: 15, title: 22, hero: 38 },
  space: { xs: 4, sm: 8, md: 12, lg: 16 },
  radius: { sm: 8, md: 12, lg: 14, pill: 999 },
  light: {
    bg: "#F6F5F1",
    surface: "#FFFFFF",
    surfaceAlt: "#FAF9F5",
    border: "#ECE8DF",
    borderStrong: "#DBD5C7",
    ink: "#15171A",
    inkMuted: "#5B5E64",
    inkSoft: "#6C6F75",
    pill: "#F0EDE4",
    pillInk: "#2A2C30",
    positive: "#0C7D56",
    negative: "#C44141",
    onNegative: "#FFFFFF",
    chipBg: "#F3F0E8",
  },
  dark: {
    bg: "#0E1210",
    surface: "#161B19",
    surfaceAlt: "#1B2220",
    border: "#262D2A",
    borderStrong: "#323A37",
    ink: "#F1EFEA",
    inkMuted: "#9BA1A0",
    inkSoft: "#868C8B",
    pill: "#222927",
    pillInk: "#E6E4DE",
    positive: "#45C596",
    negative: "#E06767",
    onNegative: "#0E1210",
    chipBg: "#1E2522",
  },
} as const;
