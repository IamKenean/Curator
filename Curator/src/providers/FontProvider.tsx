import { Archivo_900Black } from "@expo-google-fonts/archivo/900Black";
import { Lora_400Regular_Italic } from "@expo-google-fonts/lora/400Regular_Italic";
import { SpaceGrotesk_400Regular } from "@expo-google-fonts/space-grotesk/400Regular";
import { SpaceGrotesk_500Medium } from "@expo-google-fonts/space-grotesk/500Medium";
import { useFonts } from "expo-font";
import { createContext, useContext, type ReactNode } from "react";
import { fonts } from "../theme/typography";

type FontContextValue = {
  ready: boolean;
};

const FontContext = createContext<FontContextValue>({ ready: false });

export function FontProvider({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts({
    [fonts.display]: Archivo_900Black,
    [fonts.quote]: Lora_400Regular_Italic,
    [fonts.ui]: SpaceGrotesk_400Regular,
    [fonts.uiMedium]: SpaceGrotesk_500Medium
  });

  return <FontContext.Provider value={{ ready: loaded || Boolean(error) }}>{children}</FontContext.Provider>;
}

export function useFontsReady() {
  return useContext(FontContext);
}
