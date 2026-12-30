import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteObject, storageReady } from "@/lib/studio/storage";

// Keeps the free 10 GB of video storage from filling up, with no one having to delete anything. Two weeks after a
// video leaves the Inbox (approved, rejected, sent back or replaced), its files are deleted from B2, but never while
// one of its posts still needs the film (a draft, or a post scheduled or going out). Claude's chat keeps the originals.

const keepDays = 14;
const unfinished = ["draft", "scheduled", "publishing"];

export async function cleanStudioFiles() {
  if (!storageReady()) return { deleted: 0, skipped: "storage not set up" };
  const admin = createSupabaseAdminClient();
  const cutoff = new Date(Date.now() - keepDays * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin.from("studio_videos").select("id,post_ids,video_path,clean_path,poster_path")
    .is("files_deleted_at", null).neq("status", "waiting").lt("reviewed_at", cutoff).order("reviewed_at").limit(20);
  if (error) throw error;
  let deleted = 0;
  for (const row of data ?? []) {
    const postIds = Array.isArray(row.post_ids) ? (row.post_ids as string[]) : [];
    if (postIds.length) {
      const { data: posts, error: postsError } = await admin.from("posts").select("status").in("id", postIds);
      if (postsError || (posts ?? []).some((post) => unfinished.includes(post.status as string))) continue;
    }
    const keys = [row.video_path, row.clean_path, row.poster_path].filter((key): key is string => Boolean(key));
    await Promise.all(keys.map(deleteObject));
    await admin.from("studio_videos").update({ files_deleted_at: new Date().toISOString() }).eq("id", row.id);
    deleted++;
  }
  return { deleted };
}
