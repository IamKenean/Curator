import type { PresetRankingListType, RankingListType, UserRankingListMeta } from "../types";

export type { RankingListType, PresetRankingListType };

export type RankingListTypeOption = {
  id: PresetRankingListType;
  label: string;
};

export const DEFAULT_RANKING_LIST_TYPE: PresetRankingListType = "all-time";

export const CANON_RANKING_LIST_TYPE: RankingListTypeOption = {
  id: "all-time",
  label: "of all time"
};

export const GENRE_RANKING_LIST_TYPES: RankingListTypeOption[] = [
  { id: "drama", label: "drama" },
  { id: "comedy", label: "comedy" },
  { id: "romance", label: "romance" },
  { id: "crime", label: "crime" },
  { id: "mystery", label: "mystery" },
  { id: "horror", label: "horror" },
  { id: "adventure", label: "adventure" },
  { id: "sci-fi", label: "sci fi" },
  { id: "action", label: "action" },
  { id: "fantasy", label: "fantasy" }
];

export const PRESET_RANKING_LIST_TYPES: RankingListTypeOption[] = [
  CANON_RANKING_LIST_TYPE,
  ...GENRE_RANKING_LIST_TYPES
];

/** @deprecated Use PRESET_RANKING_LIST_TYPES */
export const RANKING_LIST_TYPES = PRESET_RANKING_LIST_TYPES;

const PRESET_IDS = new Set<PresetRankingListType>(PRESET_RANKING_LIST_TYPES.map((option) => option.id));

export function isPresetRankingListType(value: string): value is PresetRankingListType {
  return PRESET_IDS.has(value as PresetRankingListType);
}

export function isCustomRankingListType(value: string): value is `custom:${string}` {
  return value.startsWith("custom:");
}

export function isRankingListType(value: string): value is RankingListType {
  return isPresetRankingListType(value) || isCustomRankingListType(value);
}

export function customRankingListType(listId: string): `custom:${string}` {
  return `custom:${listId}`;
}

export function rankingListLabel(
  listType: RankingListType,
  customLists: Pick<UserRankingListMeta, "list_type" | "name">[] = []
): string {
  const preset = PRESET_RANKING_LIST_TYPES.find((option) => option.id === listType);
  if (preset) {
    return preset.label;
  }

  const custom = customLists.find((list) => list.list_type === listType);
  if (custom) {
    return custom.name;
  }

  return CANON_RANKING_LIST_TYPE.label;
}

export function normalizeRankingListName(name: string): string {
  return name.trim();
}
