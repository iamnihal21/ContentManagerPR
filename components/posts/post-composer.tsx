"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, ImagePlus, Send } from "lucide-react";
import { toast } from "sonner";
import { useLeaveGuard } from "@/components/ui/use-leave-guard";
import { Button } from "@/components/ui/button";
import { requestErrorMessage } from "@/lib/errors";
import { postMediaLimit, postMediaTypes } from "@/lib/post-schema";
import type { ComposerProject } from "@/lib/posts";

const platforms: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn" };
const limits: Record<string, number> = { facebook: 3000, instagram: 2200, linkedin: 3000 };
const field = "mt-2 w-full rounded-lg border border-line-strong bg-panel px-3 py-2.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100";
type Action = "draft" | "publish" | "schedule";

export function PostComposer({ projects, schedulerReady }: { projects: ComposerProject[]; schedulerReady: boolean }) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [busy, setBusy] = useState("");
  const [mediaId, setMediaId] = useState<string>();
  const [pendingAction, setPendingAction] = useState<Action>();
  useLeaveGuard(busy !== "");
  const accounts = projects.find(({ id }) => id === projectId)?.accounts.filter(({ platform }) => platforms[platform]) ?? [];
  const groups = Object.keys(platforms).map((platform) => ({ platform, accounts: accounts.filter((account) => account.platform === platform) })).filter((group) => group.accounts.length);
  const destinations = accounts.filter(({ id }) => selected.includes(id));
  const instagram = destinations.some(({ platform }) => platform === "instagram");
  const max = Math.min(3000, ...destinations.map(({ platform }) => limits[platform]));
  const length = Array.from(content.trim()).length;

  // First problem that blocks this action, shown as a toast.
  function validate(action: Action): string | null {
    if (!projectId) return "Choose a project.";
    if (!selected.length) return "Select at least one account to publish to.";
    if (!content.trim() && !file) return "Write a caption or attach a photo or video.";
    if (length > max) return `Caption is ${length} characters. The limit for the selected accounts is ${max}.`;
    if (instagram && !file) return "Instagram needs a photo (JPEG) or a video (MP4).";
    if (instagram && file?.type === "image/png") return "Instagram does not accept PNG. Use a JPEG photo or an MP4 video.";
    if (instagram && file?.type === "image/jpeg" && file.size > 8 * 1024 * 1024) return "Instagram photos must be 8 MB or smaller.";
    if (file && file.type !== "video/mp4" && destinations.some(({ platform }) => platform === "linkedin")) return "LinkedIn takes an MP4 video or text only. Remove the photo or turn off LinkedIn.";
    if (action === "schedule") {
      if (!schedulerReady) return "Scheduling is not available until the publishing worker is set up.";
      if (!scheduledFor) return "Pick a date and time to schedule the post.";
      const time = new Date(scheduledFor).getTime();
      if (!Number.isFinite(time) || time <= Date.now() + 60_000) return "Choose a time at least one minute in the future.";
    }
    return null;
  }

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(action: Action) {
    if (busy) return;
    const problem = validate(action);
    if (problem) return void toast.error(problem);
    const date = new Date(scheduledFor);
    const progress = (text: string) => { setBusy(text); toast.loading(text, { id: "post" }); };
    setPendingAction(action);
    progress(file && !mediaId ? `Uploading media (${Math.ceil(file.size / 1024 / 1024)} MB)… keep this window open` : "Saving post…");
    try {
      let uploadedId = mediaId;
      if (file && !uploadedId) {
        const start = await fetch("/api/posts/media", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: file.type, size: file.size }),
        });
        const ticket = await start.json();
        if (!start.ok) throw new Error(ticket.error ?? "Could not start the upload.");
        const put = await fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: file });
        if (!put.ok) throw new Error(`Storage refused the file (HTTP ${put.status}). Try again.`);
        uploadedId = ticket.mediaId as string;
        setMediaId(uploadedId);
      }
      progress(action === "publish" ? "Publishing…" : "Saving post…");
      const response = await fetch("/api/posts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, content, socialAccountIds: selected, action, mediaId: uploadedId,
          scheduledFor: action === "schedule" ? date.toISOString() : undefined }),
      });
      const result = await response.json() as { status?: string; error?: string; results?: { error?: string }[] };
      const details = result.results?.flatMap(({ error }) => error ? [error] : []).join(" ");
      if (!response.ok && !result.status) throw new Error(result.error ?? "Could not save the post.");
      const messages: Record<string, string> = {
        draft: "Draft saved. Find it in Calendar.", scheduled: "Post scheduled. Find it in Calendar.",
        published: "The selected platforms accepted the post.", publishing: "The publishing worker has picked up your post.",
        partially_failed: "Some destinations failed. Check Overview before choosing where to repost.", failed: "Publishing failed.",
      };
      const failed = result.status === "failed" || result.status === "partially_failed";
      toast[failed ? "error" : "success"](messages[result.status ?? ""] ?? "Post saved.", { id: "post", description: details || undefined, duration: failed ? 12_000 : 5000 });
      if (response.ok && result.status !== "partially_failed") {
        setContent(""); setFile(undefined); setPreview(""); setMediaId(undefined); setScheduledFor("");
      }
      if (result.status === "partially_failed") setSelected([]);
      router.refresh();
    } catch (error) {
      toast.error(requestErrorMessage(error, "Could not save the post."), { id: "post" });
    } finally {
      setBusy("");
      setPendingAction(undefined);
    }
  }

  if (!projects.length) return <div className="rounded-2xl border border-dashed border-line-strong bg-panel p-8">
    <h2 className="text-lg font-semibold">Create a project first</h2>
    <Link href="/projects" className="mt-2 inline-block text-brand-300 underline">Open Projects to assign connected accounts</Link>
  </div>;

  return (
    <form onSubmit={(event) => { event.preventDefault(); void submit("publish"); }}>
      <fieldset disabled={Boolean(busy)} className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <section className="space-y-5 rounded-2xl border border-line bg-panel p-5 sm:p-6">
          <label className="block text-sm font-semibold">Project
            <select className={field} value={projectId} onChange={(event) => { setProjectId(event.target.value); setSelected([]); }}>
              {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Caption
            <textarea className={field} rows={6} value={content} maxLength={6000} onChange={(event) => setContent(event.target.value)}
              placeholder="Write the caption for your post…" />
            <span className={`block text-right text-sm ${length > max ? "text-rose-700" : "text-muted"}`}>
              {length} / {max}
            </span>
          </label>
          <div className="rounded-xl border border-dashed border-line-strong bg-canvas p-4">
            <label className="block text-sm font-semibold">
              <span className="flex items-center gap-2"><ImagePlus className="size-5" /> Add image or video</span>
              <input key={file?.name ?? "empty"} className="mt-3 w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-100 file:px-3 file:py-2 file:font-semibold file:text-brand-300"
                type="file" accept={postMediaTypes.join(",")} onChange={(event) => {
                  const candidate = event.target.files?.[0];
                  if (!candidate) return;
                  if (!postMediaTypes.some((type) => type === candidate.type) || !candidate.size || candidate.size > postMediaLimit(candidate.type)) {
                    event.target.value = "";
                    toast.error(candidate.size > postMediaLimit(candidate.type) ? (candidate.type === "video/mp4" ? "Videos can be up to 300 MB." : "Photos can be up to 50 MB.") : "Choose a JPEG, PNG or MP4 file.");
                    return;
                  }
                  setFile(candidate); setPreview(""); setMediaId(undefined);
                }} />
            </label>
            <p className="mt-2 text-sm text-muted">One file: an MP4 up to 300 MB, or a photo up to 50 MB. Facebook accepts JPEG, PNG and MP4. Instagram accepts JPEG up to 8 MB or MP4 Reels.</p>
            {file && <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <span className="truncate">{file.name}</span>
              <button type="button" className="font-semibold text-brand-300 underline" onClick={() => { setFile(undefined); setPreview(""); setMediaId(undefined); }}>Remove</button>
            </div>}
          </div>
          <div className="border-t border-line-soft pt-4">
            <label className="block text-sm font-semibold">Schedule date and time
              <input className={field} type="datetime-local" value={scheduledFor} disabled={!schedulerReady} onChange={(event) => setScheduledFor(event.target.value)} />
            </label>
            <p className="mt-2 text-sm text-muted">{schedulerReady ? "Uses your device’s local time." : "Scheduling becomes available once the publishing worker is configured."}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" loading={busy !== "" && pendingAction === "draft"} onClick={() => void submit("draft")}>Save draft</Button>
            <Button type="button" variant="secondary" loading={busy !== "" && pendingAction === "schedule"} onClick={() => void submit("schedule")}>{pendingAction !== "schedule" && <CalendarClock className="size-4" />} Schedule</Button>
            <Button type="submit" loading={busy !== "" && pendingAction === "publish"}>{pendingAction !== "publish" && <Send className="size-4" />} Publish now</Button>
          </div>
          {busy && <p role="status" className="text-right text-sm text-muted">{busy}</p>}
        </section>
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">Publish to</h2>
              {accounts.length > 0 && <span className="num text-xs text-muted">{selected.length} of {accounts.length} selected</span>}
            </div>
            <div className="mt-3 space-y-4">
              {groups.map((group) => {
                const ids = group.accounts.map((account) => account.id);
                const all = ids.every((id) => selected.includes(id));
                return <div key={group.platform}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">{platforms[group.platform]} · {ids.length}</span>
                    {ids.length > 1 && <button type="button" className="text-xs font-semibold text-muted underline hover:text-ink"
                      onClick={() => setSelected(all ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])])}>{all ? "Clear" : "Select all"}</button>}
                  </div>
                  <div className="grid gap-2">
                    {group.accounts.map((account) => (
                      <label key={account.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 has-checked:border-brand-500 has-checked:bg-brand-50">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={selected.includes(account.id)}
                          onChange={(event) => setSelected(event.target.checked ? [...selected, account.id] : selected.filter((id) => id !== account.id))} />
                        <span className="min-w-0"><span className="block truncate font-medium">{account.displayName}</span>
                          <span className="text-sm text-muted">{account.username ? `@${account.username}` : platforms[account.platform]}</span></span>
                      </label>
                    ))}
                  </div>
                </div>;
              })}
              {!accounts.length && <Link className="text-sm text-brand-300 underline" href="/projects">Assign accounts in Projects</Link>}
            </div>
          </section>
          <section className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="flex items-center gap-2 border-b border-line-soft p-4"><CheckCircle2 className="size-5 text-brand-300" /><h2 className="font-semibold">Post preview</h2></div>
            {preview && (file?.type === "video/mp4" ? <video controls src={preview} className="max-h-80 w-full bg-slate-950" /> :
              <img src={preview} alt="Attached post image" className="max-h-80 w-full bg-canvas object-contain" />)}
            <p className="whitespace-pre-wrap break-words p-4 text-base text-secondary">{content.trim() || "Your caption will appear here."}</p>
          </section>
        </div>
      </fieldset>
    </form>
  );
}
