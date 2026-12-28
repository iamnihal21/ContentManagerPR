"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getErrorMessage } from "@/lib/errors";
import { assertWorkspaceWriter, getDefaultWorkspaceId } from "@/lib/social/connections";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Returns an error message instead of throwing, so the button can show it as a toast. */
export async function cancelScheduledPost(id: string): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(id).success) return { error: "Post not found." };
  try {
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return { error: "Sign in to cancel a scheduled post." };
    const workspace = await getDefaultWorkspaceId(user.id);
    if (!workspace) return { error: "Post not found." };
    await assertWorkspaceWriter(user.id, workspace);
    const { data, error } = await createSupabaseAdminClient().from("posts").update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", id).eq("workspace_id", workspace).eq("status", "scheduled").select("id");
    if (error) throw error;
    // Zero rows means the worker already started publishing it.
    if (!data.length) return { error: "This post is already publishing or no longer scheduled, so it cannot be cancelled." };
    revalidatePath("/calendar");
    revalidatePath("/posts");
    revalidatePath("/");
    return {};
  } catch (error) {
    console.error("Cancel scheduled post failed", getErrorMessage(error));
    return { error: getErrorMessage(error).startsWith("You do not have permission") ? getErrorMessage(error) : "Could not cancel the post. Try again." };
  }
}
