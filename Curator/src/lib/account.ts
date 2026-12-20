import { supabase } from "./supabase";

const AVATAR_BUCKET = "avatars";

/** Remove every file under avatars/<userId>/. Storage can't be cleared from SQL. */
async function removeAvatarFiles(userId: string) {
  const { data, error } = await supabase.storage.from(AVATAR_BUCKET).list(userId, { limit: 1000 });
  if (error) {
    throw new Error(error.message);
  }

  const paths = (data ?? []).map((file) => `${userId}/${file.name}`);
  if (paths.length === 0) {
    return;
  }

  const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove(paths);
  if (removeError) {
    throw new Error(removeError.message);
  }
}

/**
 * Permanently delete the signed-in user's account and everything tied to it.
 * Avatar files go first so a failure there leaves the account intact to retry.
 */
export async function deleteMyAccount(userId: string) {
  await removeAvatarFiles(userId);

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    throw new Error(error.message);
  }
}
