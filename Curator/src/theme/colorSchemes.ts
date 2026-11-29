export type ColorScheme = {
  background: string;
  card: string;
  accent: string;
  star: string;
  /** Primary copy — titles, names, headings. */
  text: string;
  /** Secondary copy — descriptions, dates, supporting labels. */
  muted: string;
  /** Tertiary copy — metadata, placeholders, supplementary labels. */
  subtle: string;
  border: string;
  success: string;
};

export const defaultColors: ColorScheme = {
  background: "#0F0F0F",
  card: "#1A1A1A",
  accent: "#E63946",
  star: "#E50914",
  text: "#FFFFFF",
  muted: "#B0B0B0",
  subtle: "#858585",
  border: "#2A2A2A",
  success: "#51CF66"
};

/** Fill missing text roles on stored palettes without rewriting their surfaces. */
export function ensureColorScheme(palette: ColorScheme): ColorScheme {
  return {
    ...defaultColors,
    ...palette,
    text: palette.text || defaultColors.text,
    muted: palette.muted || defaultColors.muted,
    subtle: palette.subtle || defaultColors.subtle
  };
}

export type ThemeMode = "default" | "app" | "poster";

export const THEME_STORAGE_KEY = "curator.themeMode";
export const APP_THEME_STORAGE_KEY = "curator.appThemeId";

export function colorsForMode(
  mode: ThemeMode,
  options?: { posterPalette?: ColorScheme | null; appPalette?: ColorScheme | null }
): ColorScheme {
  if (mode === "poster" && options?.posterPalette) {
    return ensureColorScheme(options.posterPalette);
  }

  if (mode === "app" && options?.appPalette) {
    return ensureColorScheme(options.appPalette);
  }

  return defaultColors;
}

export function normalizeStoredThemeMode(value: string | null): ThemeMode {
  if (value === "poster" || value === "app") {
    return value;
  }
  return "default";
}
