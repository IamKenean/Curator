import type { TextStyle } from "react-native";

/**
 * Type roles (locked):
 * - Display: Archivo Black — wordmark and screen titles only
 * - Quote: Lora Italic 400 — quoted language only
 * - UI: Space Grotesk Regular / Medium — machinery
 *
 * Expo's Archivo package does not ship ExtraCondensed. Display is the
 * normal-width Black cut until a condensed file is added.
 *
 * Loaded faces already carry weight/style. Always use fontWeight "400"
 * and fontStyle "normal" so iOS does not synthesize a second cut.
 */
export const fonts = {
  display: "Archivo_900Black",
  quote: "Lora_400Regular_Italic",
  ui: "SpaceGrotesk_400Regular",
  uiMedium: "SpaceGrotesk_500Medium"
} as const;

const loadedCut: Pick<TextStyle, "fontWeight" | "fontStyle"> = {
  fontWeight: "400",
  fontStyle: "normal"
};

export const type = {
  display: { fontFamily: fonts.display, ...loadedCut },
  quote: { fontFamily: fonts.quote, ...loadedCut },
  ui: { fontFamily: fonts.ui, ...loadedCut },
  uiMedium: { fontFamily: fonts.uiMedium, ...loadedCut }
} satisfies Record<string, TextStyle>;
