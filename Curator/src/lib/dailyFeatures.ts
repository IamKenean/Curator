/** UTC calendar day + a stable hash so every client lands on the same daily picks. */

export function getUtcDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getUtcDayEnd(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export function hashDayKey(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function pickDailyItems<T>(items: T[], count: number, salt: string, now = new Date()): T[] {
  if (items.length === 0 || count <= 0) {
    return [];
  }

  const start = hashDayKey(`${getUtcDayKey(now)}:${salt}`) % items.length;
  const size = Math.min(count, items.length);
  const picked: T[] = [];

  for (let offset = 0; offset < size; offset += 1) {
    picked.push(items[(start + offset) % items.length]);
  }

  return picked;
}
