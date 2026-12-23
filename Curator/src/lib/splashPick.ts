/** How often a new line still turns up once someone has chosen their own greeting. */
export const CUSTOMIZED_NEW_LINE_CHANCE = 1 / 3;

/**
 * The uncollected line this open should show, or null to greet as the settings say.
 * `keys` is the whole catalog with the finale last; the finale waits until it is the only one left.
 */
export function pickNewLineKey(
  keys: string[],
  seenKeys: string[],
  customized: boolean,
  random: () => number = Math.random
): string | null {
  const seen = new Set(seenKeys);
  const unseen = keys.filter((key) => !seen.has(key));
  if (unseen.length === 0 || (customized && random() >= CUSTOMIZED_NEW_LINE_CHANCE)) {
    return null;
  }
  const finale = keys[keys.length - 1];
  const pool = unseen.length > 1 ? unseen.filter((key) => key !== finale) : unseen;
  return pool[Math.floor(random() * pool.length)] ?? null;
}
