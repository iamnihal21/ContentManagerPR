"use client";

import { useEffect, useState, useTransition, type DragEvent, type ReactNode, type RefObject } from "react";
import { Check, Copy, FileJson, Film, Image as ImageIcon, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { createConnectorKey, disconnectConnector, finishInboxUpload, startInboxUpload } from "@/app/inbox/actions";
import { Button } from "@/components/ui/button";
import type { ClaudeConnector } from "@/lib/inbox";
import { sortClaudeFiles } from "@/lib/studio/files";
import { studioMaxFile, studioMaxPoster } from "@/lib/studio/schema";

const dialogClass = "m-auto w-[min(600px,calc(100vw-24px))] rounded-[18px] bg-panel p-0 text-ink shadow-[0_30px_80px_-20px_#000a] backdrop:bg-[#04140daa]";
const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
const copy = (text: string, done = "Copied.") => navigator.clipboard.writeText(text).then(() => toast.success(done), () => toast.error("Select the text and copy it by hand."));

function ago(iso: string | null) {
  if (!iso) return "not used yet";
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 60) return minutes < 1 ? "used just now" : `used ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `used ${hours} h ago` : `used ${Math.round(hours / 24)} days ago`;
}

/** A JPG of at most 2 MB (YouTube's thumbnail limit) drawn from a picture or a video frame, 1080 wide at most. */
async function toThumbnail(source: CanvasImageSource, width: number, height: number, name: string) {
  const scale = Math.min(1, 1080 / width);
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width * scale), height: Math.round(height * scale) });
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.9, 0.82, 0.74, 0.66]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= studioMaxPoster) return new File([blob], name, { type: "image/jpeg" });
  }
  throw new Error("The thumbnail could not be made small enough. Ask Claude for a smaller thumbnail.jpg.");
}

/** Every video needs a thumbnail. When none was dropped, take one from the film itself (the frame at 1.5 seconds). */
async function thumbnailFromFilm(film: File) {
  const url = URL.createObjectURL(film);
  try {
    const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: url });
    const wait = (event: string) => new Promise<void>((resolve, reject) => {
      video.addEventListener(event, () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error("This browser could not read the film to make a thumbnail. Drop Claude's thumbnail.jpg too.")), { once: true });
    });
    await wait("loadeddata");
    const seeked = wait("seeked");
    video.currentTime = Math.min(1.5, (video.duration || 3) / 2);
    await seeked;
    return await toThumbnail(video, video.videoWidth, video.videoHeight, "thumbnail-from-film.jpg");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Claude's thumbnail as it is when it already fits; otherwise saved again as a JPG of at most 2 MB. */
async function fitThumbnail(file: File) {
  if (file.type === "image/jpeg" && file.size <= studioMaxPoster) return file;
  const picture = await createImageBitmap(file);
  return toThumbnail(picture, picture.width, picture.height, "thumbnail.jpg");
}

/** The owner drops the files Claude made (film, version without music, thumbnail, delivery.json); they go straight to storage. */
export function AddFromClaudeDialog({ dialog, onAdded }: { dialog: RefObject<HTMLDialogElement | null>; onAdded: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [over, setOver] = useState(false);
  const [busy, start] = useTransition();
  const sorted = sortClaudeFiles(files, studioMaxFile);
  const addFiles = (list: FileList | null) => list && setFiles((current) => [...current.filter((file) => ![...list].some((added) => added.name === file.name)), ...list]);
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); addFiles(event.dataTransfer.files); };
  const ready = Boolean(sorted.video && (sorted.delivery || pasted.trim()));

  function send() {
    const { video, clean, poster, delivery } = sorted;
    if (!video) return;
    start(async () => {
      const toastId = toast.loading("Reading delivery.json…");
      try {
        const deliveryText = delivery ? await delivery.text() : pasted;
        toast.loading(poster ? "Checking the thumbnail…" : "Making a thumbnail from the film…", { id: toastId });
        const thumbnail = poster ? await fitThumbnail(poster) : await thumbnailFromFilm(video);
        const started = await startInboxUpload({ video: video.size, clean: clean?.size, poster: thumbnail.size });
        if (started.error || !started.uploadId || !started.targets) throw new Error(started.error ?? "The upload could not start.");
        const byKind = { video, clean, poster: thumbnail };
        for (const target of started.targets) {
          const file = byKind[target.file];
          if (!file) continue;
          toast.loading(`Uploading ${file.name} (${megabytes(file.size)})…`, { id: toastId, description: "Keep this window open." });
          const put = await fetch(target.url, { method: "PUT", headers: target.headers, body: file });
          if (!put.ok) throw new Error(`Storage refused ${file.name} (HTTP ${put.status}). Try again.`);
        }
        toast.loading("Adding to the Inbox…", { id: toastId, description: undefined });
        const finished = await finishInboxUpload(started.uploadId, deliveryText);
        if (finished.error) throw new Error(finished.error);
        toast.success(`"${finished.title}" is in the Inbox.`, { id: toastId, description: undefined });
        setFiles([]); setPasted("");
        dialog.current?.close();
        onAdded();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "The video could not be added.", { id: toastId, description: undefined });
      }
    });
  }

  const row = (icon: ReactNode, label: string, file: File | undefined, note?: string) => (
    <li className="flex items-center gap-3 py-2">
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${file ? "bg-ai-soft text-ai" : "bg-raised text-faint"}`} aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span>
        <span className="block truncate text-[13px] text-muted">{file ? `${file.name} · ${megabytes(file.size)}` : note}</span></span>
      {file && <Check className="size-4 shrink-0 text-ai" aria-label="Found" />}
    </li>
  );

  return <dialog ref={dialog} className={dialogClass}>
    <form method="dialog" className="grid gap-3.5 p-[22px]" onSubmit={(event) => { event.preventDefault(); send(); }}>
      <h2 className="section-title">Add a video from Claude</h2>
      <p className="text-[13px] text-muted">For when Claude could not send it by itself. Download the files Claude made in the chat, then drop them all here at once.</p>
      <label onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
        className={`block cursor-pointer rounded-[14px] border-2 border-dashed p-5 text-center transition-colors ${over ? "border-em bg-ai-soft" : "border-line"}`}>
        <span className="block font-bold">Drop the files here</span>
        <span className="mt-1 block text-[13px] text-muted">or click to choose: the mp4, the version without music, thumbnail.jpg and delivery.json</span>
        <input type="file" multiple accept="video/mp4,video/quicktime,image/jpeg,image/png,application/json,.json" className="sr-only" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
      </label>

      <ul className="divide-y divide-line-soft rounded-xl border border-line px-3.5">
        {row(<Film className="size-4" />, "The film", sorted.video, "Needed. Sent exactly as made, any size up to 300 MB.")}
        {row(<Film className="size-4" />, "Version without music", sorted.clean, "Optional")}
        {row(<ImageIcon className="size-4" />, "Thumbnail", sorted.poster, "Not dropped: one is made from the film automatically")}
        {row(<FileJson className="size-4" />, "delivery.json", sorted.delivery, pasted.trim() ? "Pasted below" : "Needed: captions, facts and checks come from it")}
      </ul>

      {sorted.tooBig.length > 0 && <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{sorted.tooBig.map((file) => file.name).join(", ")} {sorted.tooBig.length > 1 ? "are" : "is"} over 300 MB, Instagram's limit for a Reel. Ask Claude in the chat for a shorter cut.</span></p>}

      {!sorted.delivery && <>
        <label className="text-[13px] text-muted" htmlFor="delivery-text">No delivery.json? Paste its text here</label>
        <textarea id="delivery-text" className="min-h-[90px] w-full rounded-lg border border-line bg-page p-3 font-mono text-[13px]" placeholder='{ "title": "…", "posts": { "instagram": "…" } }' value={pasted} onChange={(event) => setPasted(event.target.value)} />
      </>}

      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="go" type="submit" loading={busy} disabled={!ready}>Add to Inbox</Button>
        <Button variant="secondary" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</Button>
        {files.length > 0 && !busy && <button type="button" className="text-[13px] text-muted underline" onClick={() => setFiles([])}>Clear files</button>}
      </div>
    </form>
  </dialog>;
}

/** Setting up the portal as a claude.ai connector: one secret address, two settings in claude.ai, one in the Project. */
export function ConnectorDialog({ dialog, connector, onChanged }: { dialog: RefObject<HTMLDialogElement | null>; connector: ClaudeConnector; onChanged: () => void }) {
  const [origin, setOrigin] = useState("");
  const [address, setAddress] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => setOrigin(window.location.origin), []);
  const local = /^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(origin);

  function makeKey() {
    start(async () => {
      const result = await createConnectorKey();
      if (result.error || !result.key) return void toast.error(result.error ?? "The address could not be made.");
      setAddress(`${origin}/api/mcp/${result.key}`);
      onChanged();
    });
  }
  function disconnect() {
    start(async () => {
      const result = await disconnectConnector();
      if (result.error) return void toast.error(result.error);
      setAddress("");
      toast("Disconnected. The old address no longer works.");
      onChanged();
    });
  }

  const step = (number: number, body: ReactNode) => <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-bold" aria-hidden>{number}</span><div className="min-w-0 text-sm leading-relaxed">{body}</div></li>;

  return <dialog ref={dialog} className={dialogClass}>
    <div className="grid gap-4 p-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">Claude connector</h2>
        {!connector.setupNeeded && <span className={`pill ${connector.connected ? "pill-ok" : ""}`}>{connector.connected ? `Connected · ${ago(connector.lastUsed)}` : "Not connected"}</span>}
      </div>

      {connector.setupNeeded
        ? <p className="text-sm text-muted">One setup step left: apply the migration <code>202612300001_claude_project_delivery.sql</code> to the database, then come back here.</p>
        : <>
          <p className="text-sm text-muted">When a video is ready in your PropShort Project, Claude sends it here by itself, at full quality. When you ask for changes, Claude reads your notes from here. The connector can only add videos to this Inbox: it cannot post, schedule or see your accounts. You still approve every post.</p>
          {!connector.storageReady && <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>Video storage is not set up yet: add the four B2_ settings in Vercel and redeploy. Until then Claude cannot send videos.</span></p>}
          {local && <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>This is the portal on your computer ({origin}). claude.ai can only reach the live portal, so make the address there.</span></p>}

          {address
            ? <div className="rounded-xl border border-em bg-ai-soft p-3.5">
              <p className="text-[13px] font-semibold text-ai">Your connector address: copy it now, it is shown only once</p>
              <div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-lg bg-panel px-2.5 py-2 text-[12.5px]">{address}</code>
                <Button size="sm" variant="secondary" onClick={() => copy(address, "Address copied.")}><Copy className="size-4" aria-hidden />Copy</Button></div>
              <p className="mt-2 text-[12.5px] text-muted">Treat it like a password: whoever has it can add videos to this Inbox.</p>
            </div>
            : <div className="flex flex-wrap gap-2.5">
              <Button variant="go" loading={busy} onClick={makeKey}>{connector.connected ? "Make a new address" : "Make the connector address"}</Button>
              {connector.connected && <Button variant="danger" disabled={busy} onClick={disconnect}>Disconnect</Button>}
            </div>}
          {connector.connected && !address && <p className="-mt-2 text-[12.5px] text-muted">A new address cuts off the old one: paste the new one into every Claude account that uses the Project.</p>}

          <ol className="grid gap-3 border-t border-line pt-4">
            {step(1, <>In claude.ai open <b>Customize → Connectors → Add custom connector</b>. Name it <b>PropShort portal</b>, paste the address, no sign-in. Using the Project in more than one Claude account? Paste the same address in each one.</>)}
            {step(2, <>In <b>Settings → Capabilities</b>, under code execution, allow network access to package managers and specific domains, and add this domain to the allowed domains:{" "}
              {connector.storageHost
                ? <button type="button" className="inline-flex items-center gap-1 rounded bg-raised px-1.5 font-mono text-[12.5px]" onClick={() => copy(connector.storageHost, "Domain copied.")}>{connector.storageHost}<Copy className="size-3" aria-hidden /></button>
                : <span className="font-semibold">your B2 endpoint (shown here once storage is set up)</span>}. Claude uploads the video there.</>)}
            {step(3, <>In the <b>PropShort Project</b>, replace <b>00_PROJECT_INSTRUCTIONS.md</b> with the new version (STEP 6: the thumbnail and sending to the portal), and turn on the PropShort portal connector in the chat&apos;s tools menu.</>)}
            {step(4, <>Write <b>go</b> in the Project. When the video is done, it appears here with its thumbnail, waiting for your approval. To get changes, tap <b>Ask for changes</b> here, then write <b>fix</b> in the same chat.</>)}
          </ol>
        </>}
      <div><Button variant="secondary" onClick={() => dialog.current?.close()}>Close</Button></div>
    </div>
  </dialog>;
}
