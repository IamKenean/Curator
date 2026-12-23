import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

const PREFIX = "curator.screen.v1.";
const memory = new Map<string, { value: unknown; json: string }>();

function seed<T>(key: string | null, initial: T) {
  const saved = key ? memory.get(key) : undefined;
  return saved ? { key, value: saved.value as T, filled: true } : { key, value: initial, filled: false };
}

/** True once this session has loaded or restored something under this key. */
export function hasSavedState(key: string) {
  return memory.has(key);
}

/** Stores a value for useSavedState to open with. Returns the old object when nothing changed, so screens don't redraw. */
export function saveState<T>(key: string, value: T, disk = true): T {
  const json = JSON.stringify(value);
  const previous = memory.get(key);
  if (previous?.json === json) {
    return previous.value as T;
  }
  memory.set(key, { value, json });
  if (disk) {
    void AsyncStorage.setItem(PREFIX + key, json).catch(() => undefined);
  }
  return value;
}

/** On sign-out: nothing one person saw stays on the phone for the next. */
export async function clearSavedState() {
  memory.clear();
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(PREFIX)));
  } catch {
    // Storage unavailable; keys are per user, so another account never reads them.
  }
}

/**
 * State that opens with what this screen showed last time, so a page is never blank while it refreshes.
 * Put the user id in the key. Returns [value, save, filled]; filled is false until there is something to show.
 * `disk: false` keeps it for this session only.
 */
export function useSavedState<T>(key: string | null, initial: T, { disk = true }: { disk?: boolean } = {}) {
  const [entry, setEntry] = useState(() => seed(key, initial));
  const current = entry.key === key ? entry : seed(key, initial);

  useEffect(() => {
    if (!key || !disk || memory.has(key)) {
      return;
    }
    let cancelled = false;
    void AsyncStorage.getItem(PREFIX + key)
      .then((raw) => {
        // A fresh load may have landed first; never put old data over it.
        if (cancelled || !raw || memory.has(key)) {
          return;
        }
        const value = JSON.parse(raw) as T;
        memory.set(key, { value, json: raw });
        setEntry({ key, value, filled: true });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [disk, key]);

  const save = useCallback(
    (value: T) => {
      if (!key) {
        return;
      }
      const kept = saveState(key, value, disk);
      setEntry((now) => (now.key === key && now.filled && now.value === kept ? now : { key, value: kept, filled: true }));
    },
    [disk, key]
  );

  return [current.value, save, current.filled] as const;
}

/**
 * Runs load when the tab mounts (tabs preload) and each time it gets focus, but skips a run while the
 * same load is still going: mount and first focus used to fetch everything twice.
 */
export function useScreenLoad(load: () => Promise<void>) {
  const running = useRef<(() => Promise<void>) | null>(null);
  const run = useCallback(() => {
    if (running.current === load) {
      return;
    }
    running.current = load;
    void load().finally(() => {
      if (running.current === load) {
        running.current = null;
      }
    });
  }, [load]);

  useEffect(run, [run]);
  useFocusEffect(run);
}
