import { supabase } from "./supabase";
import type { TmdbSearchResult, UserProfile } from "../types";

export type UpdateProfileInput = {
  username: string;
  bio: string;
  avatarUrl: string;
  favoriteFilm?: TmdbSearchResult | null;
};

function cleanNullable(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extensionForContentType(contentType: string) {
  if (contentType.includes("png")) {
    return "png";
  }
  if (contentType.includes("webp")) {
    return "webp";
  }
  return "jpg";
}

export async function uploadProfileAvatar(userId: string, imageUri: string): Promise<string> {
  const response = await fetch(imageUri);
  const arrayBuffer = await response.arrayBuffer();
  const contentType = response.headers.get("content-type") ?? "image/jpeg";
  const extension = extensionForContentType(contentType);
  const path = `${userId}/avatar-${Date.now()}.${extension}`;

  const { error } = await supabase.storage.from("avatars").upload(path, arrayBuffer, {
    cacheControl: "3600",
    contentType,
    upsert: true
  });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

export async function updateUserProfile(userId: string, input: UpdateProfileInput): Promise<UserProfile> {
  const username = input.username.trim();
  if (username.length < 2) {
    throw new Error("Username must be at least 2 characters.");
  }

  const row: Record<string, unknown> = {
    username,
    bio: cleanNullable(input.bio),
    avatar_url: cleanNullable(input.avatarUrl)
  };

  if (input.favoriteFilm !== undefined) {
    row.favorite_film_tmdb_id = input.favoriteFilm?.id ?? null;
    row.favorite_film_media_type = input.favoriteFilm?.media_type ?? null;
    row.favorite_film_title = input.favoriteFilm?.title ?? null;
    row.favorite_film_year = input.favoriteFilm?.year ?? null;
    row.favorite_film_poster_path = input.favoriteFilm?.poster_path ?? null;
  }

  const { data, error } = await supabase
    .from("users")
    .update(row)
    .eq("id", userId)
    .select("*")
    .single();

  if (error) {
    const duplicate = error.message.toLowerCase().includes("duplicate") || error.code === "23505";
    throw new Error(duplicate ? "That username is taken." : error.message);
  }

  return data as UserProfile;
}
