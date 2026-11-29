import {
  isCustomRankingListType,
  normalizeRankingListName,
  type RankingListType
} from "./rankingListTypes";
import { supabase } from "./supabase";
import type { UserRankingListMeta } from "../types";

type UserRankingListRow = {
  id: string;
  user_id: string;
  list_type: string;
  name: string;
  created_at: string;
};

function isMissingTable(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42P01" || message.includes("user_ranking_lists") || message.includes("does not exist");
}

function isMissingRpc(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

function isDuplicateName(error: { message?: string; code?: string }) {
  return error.code === "23505" || (error.message ?? "").toLowerCase().includes("user_ranking_lists_name_unique_idx");
}

function mapRow(row: UserRankingListRow): UserRankingListMeta {
  return {
    id: row.id,
    user_id: row.user_id,
    list_type: row.list_type as RankingListType,
    name: row.name,
    created_at: row.created_at
  };
}

export async function getUserCustomRankingLists(userId: string): Promise<UserRankingListMeta[]> {
  const { data, error } = await supabase
    .from("user_ranking_lists")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) {
    if (isMissingTable(error)) {
      return [];
    }
    throw new Error(error.message);
  }

  return ((data ?? []) as UserRankingListRow[]).map(mapRow);
}

export async function createUserCustomRankingList(userId: string, rawName: string): Promise<UserRankingListMeta> {
  const name = normalizeRankingListName(rawName);
  if (!name) {
    throw new Error("List name cannot be empty.");
  }

  const { data, error } = await supabase
    .from("user_ranking_lists")
    .insert({
      user_id: userId,
      name
    })
    .select("*")
    .single();

  if (error) {
    if (isMissingTable(error)) {
      throw new Error("Custom lists backend not ready. Run supabase/custom-ranking-lists.sql in Supabase SQL Editor.");
    }
    if (isDuplicateName(error)) {
      throw new Error("You already have a list with that name.");
    }
    throw new Error(error.message);
  }

  return mapRow(data as UserRankingListRow);
}

export async function deleteCustomRankingList(listId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_custom_ranking_list", {
    p_list_id: listId
  });

  if (error) {
    if (isMissingRpc(error)) {
      throw new Error("Custom lists backend not ready. Run supabase/custom-ranking-lists.sql in Supabase SQL Editor.");
    }
    throw new Error(error.message);
  }
}

export async function clearRankingList(userId: string, listType: RankingListType): Promise<void> {
  if (isCustomRankingListType(listType)) {
    throw new Error("Use delete for custom lists.");
  }

  const { error } = await supabase.rpc("clear_ranking_list", {
    p_user_id: userId,
    p_list_type: listType
  });

  if (error) {
    if (isMissingRpc(error)) {
      const { error: deleteError } = await supabase
        .from("user_rankings")
        .delete()
        .eq("user_id", userId)
        .eq("list_type", listType);

      if (deleteError) {
        throw new Error(deleteError.message);
      }
      return;
    }
    throw new Error(error.message);
  }
}

export function findCustomListId(listType: RankingListType): string | null {
  if (!isCustomRankingListType(listType)) {
    return null;
  }
  return listType.slice("custom:".length);
}
