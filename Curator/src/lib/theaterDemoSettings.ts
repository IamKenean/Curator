import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "curator.friends_theater_demo";

export async function loadTheaterDemoSetting(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(STORAGE_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function setTheaterDemoEnabled(enabled: boolean) {
  await AsyncStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
}
