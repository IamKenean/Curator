import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "curator.ranking.backdropTip.v2";

export async function hasSeenRankingBackdropTip(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(STORAGE_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function markRankingBackdropTipSeen(): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, "1");
}
