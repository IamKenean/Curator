import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "curator.home_hierarchy_demo";

export async function loadHomeHierarchyDemoSetting(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(STORAGE_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function setHomeHierarchyDemoEnabled(enabled: boolean) {
  await AsyncStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
}

export const HOME_HIERARCHY_INBOX_WIDTH = 148;
export const HOME_HIERARCHY_ARCHIVE_WIDTH = 76;
