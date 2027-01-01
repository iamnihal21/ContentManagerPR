import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { postMediaKey, postMediaLimit, postMediaTypes } from "@/lib/post-schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureDefaultWorkspace, getWorkspaceRole } from "@/lib/social/connections";
import { canWriteWorkspace } from "@/lib/security-policy";
import { signedLink, StorageNotReady } from "@/lib/studio/storage";

const uploadInput = z.object({
  type: z.enum(postMediaTypes),
  size: z.number().int().positive(),
}).refine(({ type, size }) => size <= postMediaLimit(type));

/** Hands the browser a short-lived link to put one attachment straight into video storage (B2). */
export async function POST(request: NextRequest) {
  const auth = await createSupabaseServerClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload media." }, { status: 401 });
  const workspaceId = await ensureDefaultWorkspace(user);
  if (!canWriteWorkspace(await getWorkspaceRole(user.id, workspaceId))) {
    return NextResponse.json({ error: "You do not have permission to upload media." }, { status: 403 });
  }
  const input = uploadInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose an MP4 up to 300 MB, or a JPEG or PNG up to 50 MB." }, { status: 400 });

  const mediaId = crypto.randomUUID();
  try {
    const url = signedLink("PUT", postMediaKey(workspaceId, mediaId), 2 * 60 * 60);
    return NextResponse.json({ mediaId, url, headers: { "Content-Type": input.data.type } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof StorageNotReady ? error.message : "Could not prepare the upload.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
