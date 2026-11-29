import type { ColorScheme } from "../theme/colorSchemes";

export type PremadeAppTheme = {
  id: string;
  label: string;
  palette: ColorScheme;
  swatches?: string[];
  featured?: boolean;
};

const MIDNIGHT_BASE = {
  background: "#000000",
  card: "#080808",
  text: "#FFFFFF",
  muted: "#B0B0B0",
  subtle: "#858585",
  border: "#0F0F0F",
  success: "#3DDC84"
} as const;

export const PREMADE_APP_THEMES: PremadeAppTheme[] = [
  {
    id: "midnight",
    label: "Midnight",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#FF3344",
      star: "#FF4D5A"
    },
    swatches: ["#000000", "#080808", "#FF3344", "#FF4D5A", "#B0B0B0"]
  },
  {
    id: "amber",
    label: "Amber",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#F5A623",
      star: "#FFC857"
    },
    swatches: ["#000000", "#080808", "#F5A623", "#FFC857", "#B0B0B0"]
  },
  {
    id: "cobalt",
    label: "Cobalt",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#4C8DFF",
      star: "#7AABFF"
    },
    swatches: ["#000000", "#080808", "#4C8DFF", "#7AABFF", "#B0B0B0"]
  },
  {
    id: "violet",
    label: "Violet",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#A78BFA",
      star: "#C4B5FD"
    },
    swatches: ["#000000", "#080808", "#A78BFA", "#C4B5FD", "#B0B0B0"]
  },
  {
    id: "jade",
    label: "Jade",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#34D399",
      star: "#6EE7B7",
      success: "#2DD4BF"
    },
    swatches: ["#000000", "#080808", "#34D399", "#6EE7B7", "#B0B0B0"]
  },
  {
    id: "ice",
    label: "Ice",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#5EEAD4",
      star: "#99F6E4"
    },
    swatches: ["#000000", "#080808", "#5EEAD4", "#99F6E4", "#B0B0B0"]
  },
  {
    id: "rose",
    label: "Rose",
    featured: true,
    palette: {
      ...MIDNIGHT_BASE,
      accent: "#FB7185",
      star: "#FDA4AF"
    },
    swatches: ["#000000", "#080808", "#FB7185", "#FDA4AF", "#B0B0B0"]
  },
  {
    id: "light",
    label: "Light",
    featured: true,
    palette: {
      background: "#F4F2EE",
      card: "#FFFFFF",
      accent: "#E63946",
      star: "#C41E3A",
      text: "#161616",
      muted: "#6A6A6A",
      subtle: "#757575",
      border: "#DCD8D2",
      success: "#2F9E44"
    },
    swatches: ["#F4F2EE", "#FFFFFF", "#E63946", "#161616", "#6A6A6A"]
  },
  {
    id: "carolina",
    label: "Carolina",
    featured: true,
    palette: {
      background: "#F4F8FB",
      card: "#FFFFFF",
      accent: "#7BAFD4",
      star: "#4B9CD3",
      text: "#13294B",
      muted: "#5A6E82",
      subtle: "#6E8296",
      border: "#C9D9E6",
      success: "#2F9E44"
    },
    swatches: ["#F4F8FB", "#FFFFFF", "#7BAFD4", "#13294B", "#4B9CD3"]
  }
];

const PREMADE_BY_ID = new Map(PREMADE_APP_THEMES.map((entry) => [entry.id, entry]));

export function getPremadeAppTheme(id: string): PremadeAppTheme | null {
  return PREMADE_BY_ID.get(id) ?? null;
}

export function getFeaturedAppThemes(): PremadeAppTheme[] {
  return PREMADE_APP_THEMES.filter((entry) => entry.featured);
}

export function swatchesForAppTheme(entry: PremadeAppTheme): string[] {
  if (entry.swatches?.length) {
    return entry.swatches;
  }

  const { palette } = entry;
  return [palette.background, palette.card, palette.accent, palette.star, palette.muted];
}
