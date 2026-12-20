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

/** 342px wide: sharp for posters up to ~114pt on a 3x screen, which covers most of the app. */
export const posterBaseUrl = "https://image.tmdb.org/t/p/w342";
/** 500px wide, for the few posters drawn larger than ~114pt (heroes, featured cards, mosaics). */
export const posterLargeBaseUrl = "https://image.tmdb.org/t/p/w500";

export function posterBaseUrlFor(width: number) {
  return width > 114 ? posterLargeBaseUrl : posterBaseUrl;
}
export const backdropBaseUrl = "https://image.tmdb.org/t/p/w780";
