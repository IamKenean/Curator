export type { ColorScheme, ThemeMode } from "./theme/colorSchemes";
export { colors, getActiveThemeColors, setActiveThemeColors } from "./theme/activeColors";
export { fonts, type } from "./theme/typography";

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24
};

/** Default home-feed poster card width (px). */
export const POSTER_CARD_WIDTH = 92;
/** Height = width × this ratio (standard movie poster rectangle). */
export const POSTER_ASPECT = 1.45;
export const POSTER_RADIUS = 2;

export function posterHeight(width: number = POSTER_CARD_WIDTH) {
  return width * POSTER_ASPECT;
}

export const posterBaseUrl = "https://image.tmdb.org/t/p/w500";
export const backdropBaseUrl = "https://image.tmdb.org/t/p/w780";
