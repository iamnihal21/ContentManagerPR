"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type ReactNode, type RefObject } from "react";
import { Copy, Plug } from "lucide-react";
import { toast } from "sonner";
import { approveVideo, rejectVideo, requestChanges } from "@/app/inbox/actions";
import { AddFromClaudeDialog, ConnectorDialog } from "@/components/inbox/claude-dialogs";
import { Poster } from "@/components/inbox/poster";
import { Button } from "@/components/ui/button";
import { PlatformMark, platformLabel } from "@/components/ui/platform-mark";
import { looks, type ClaudeConnector, type InboxAccount, type InboxVideo } from "@/lib/inbox";

type Tab = "instagram" | "youtube" | "linkedin" | "x" | "threads";
const tabs: [Tab, string, string[]][] = [["instagram", "Instagram + Facebook", ["instagram", "facebook"]], ["youtube", "YouTube", ["youtube"]], ["linkedin", "LinkedIn", ["linkedin"]], ["x", "X", ["x"]], ["threads", "Threads", ["threads"]]];
const limit: Record<Tab, number> = { instagram: 2200, youtube: 100, linkedin: 3000, x: 280, threads: 500 };
const aim: Record<Tab, string> = { instagram: "40 to 70 words · Comment \"LINK\" CTA", youtube: "title up to 60 characters", linkedin: "80 to 150 words", x: "up to 250 characters", threads: "up to 400 characters" };
/** Networks the portal can post to today. The others get text to copy until their connectors are built. */
const postable = ["instagram", "facebook", "youtube", "linkedin"];
const when: [string, string][] = [["evening", "This evening 7:30 PM"], ["tomorrow", "Tomorrow 1:00 PM"], ["now", "Post now"], ["pick", "Pick a time"]];
const lookName = (look: number) => looks[look] ?? "Custom";

/** The chosen time as an ISO string, in India time. "Post now" has no time. */
function postTime(timing: string, picked: string) {
  if (timing === "now") return undefined;
  if (timing === "pick") return picked ? new Date(picked).toISOString() : "";
  const ist = new Date(Date.now() + 5.5 * 3_600_000);
  const day = ist.toISOString().slice(0, 10);
  const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
  const evening = at(day, "19:30");
  if (timing === "evening") return (evening.getTime() > Date.now() + 5 * 60_000 ? evening : new Date(evening.getTime() + 86_400_000)).toISOString();
  return new Date(at(day, "13:00").getTime() + 86_400_000).toISOString();
}

type Upload = { postId?: string; targetId?: string; uploadUrl?: string; error?: string };

/** Uploads the approved video from the browser straight to YouTube, like the YouTube composer does. */
async function uploadToYouTube(video: Blob, account: InboxAccount, title: string, description: string, studioVideoId: string, publishAt?: string) {
  const start = await fetch("/api/youtube/uploads", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: account.projectId, socialAccountId: account.id, title, description, privacy: "public", fileName: "propshort.mp4", mimeType: "video/mp4", fileSize: video.size, publishAt }) });
  const started = await start.json() as Upload;
  if (!start.ok || !started.uploadUrl || !started.targetId || !started.postId) throw new Error(started.error ?? `YouTube (${account.name}) could not start the upload.`);
  const put = await fetch(started.uploadUrl, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: video });
  const videoId = put.ok ? (await put.json() as { id?: string }).id : undefined;
  const finish = await fetch(`/api/youtube/uploads/${started.targetId}`, { method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(videoId ? { status: "completed", videoId, studioVideoId } : { status: "failed", error: `YouTube rejected the upload (${put.status}).` }) });
  if (!videoId || !finish.ok) throw new Error(`YouTube (${account.name}) did not accept the video.`);
  const { thumbnailError } = await finish.json() as { thumbnailError?: string };
  if (thumbnailError) toast.warning(`YouTube (${account.name}): the video is up, but the thumbnail was not set: ${thumbnailError}.`, { duration: 12_000 });
  return started.postId;
}
const issues = ["Hook is weak", "A fact or number is wrong", "Voice sounds off", "A scene is too slow or still", "Caption needs changes", "Logo or brand problem"];

const words = (text: string) => text.replace(/#\S+/g, "").trim().split(/\s+/).filter(Boolean).length;

export function InboxView({ videos: initial, accounts, demo, publishing, connector }: { videos: InboxVideo[]; accounts: InboxAccount[]; demo: boolean; publishing: boolean; connector: ClaudeConnector | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pickedTime, setPickedTime] = useState("");
  const [videos, setVideos] = useState(initial);
  const [selected, setSelected] = useState(initial[0]?.id);
  const [tab, setTab] = useState<Tab>("instagram");
  const [checked, setChecked] = useState<Record<string, boolean[]>>({});
  const [picked, setPicked] = useState<Record<string, Record<string, boolean>>>({});
  const [timing, setTiming] = useState("evening");
  const changes = useRef<HTMLDialogElement>(null);
  const adding = useRef<HTMLDialogElement>(null);
  const fromClaude = useRef<HTMLDialogElement>(null);
  const connecting = useRef<HTMLDialogElement>(null);
  // Live: the real upload and connector windows. Demo: the sample "Add a video".
  const openAdd = () => (demo ? adding : fromClaude).current?.showModal();
  const header = <Header demo={demo} connector={connector} onAdd={openAdd} onConnect={() => connecting.current?.showModal()} />;
  const liveDialogs = !demo && <>
    <AddFromClaudeDialog dialog={fromClaude} onAdded={() => router.refresh()} />
    {connector && <ConnectorDialog dialog={connecting} connector={connector} onChanged={() => router.refresh()} />}
  </>;

  const video = videos.find((entry) => entry.id === selected) ?? videos[0];
  const pick = useMemo(() => video ? picked[video.id] ?? Object.fromEntries(accounts.map((account) => [account.id, !account.signedOut && account.brand === video.brand])) : {}, [accounts, picked, video]);
  const add = (title: string) => { const added = { ...(videos[0] ?? initial[0]), id: `v${Date.now()}`, title, arrived: "Just now" }; setVideos((list) => [added, ...list]); setSelected(added.id); toast.success("Added to the inbox."); };
  if (!video) return <>{header}<Empty demo={demo} onAdd={openAdd} />{demo && initial[0] && <AddDialog dialog={adding} onAdd={add} />}{liveDialogs}</>;

  const ticks = checked[video.id] ?? [];
  const allChecked = video.confirm.every((_, index) => ticks[index]);
  const chosen = accounts.filter((account) => pick[account.id]);
  const edit = (next: Partial<InboxVideo["posts"]>) => setVideos((list) => list.map((entry) => entry.id === video.id ? { ...entry, posts: { ...entry.posts, ...next } } : entry));
  const toggle = (id: string) => setPicked((all) => ({ ...all, [video.id]: { ...pick, [id]: !pick[id] } }));
  const remove = () => { const rest = videos.filter((entry) => entry.id !== video.id); setVideos(rest); setSelected(rest[0]?.id); setTab("instagram"); };

  function approve() {
    const label = when.find(([key]) => key === timing)?.[1] ?? "";
    if (demo) {
      toast.success(`Scheduled to ${chosen.length} accounts${timing === "now" ? " now" : ` for ${label.toLowerCase()}`}. Demo only: nothing is posted.`);
      return remove();
    }
    const at = postTime(timing, pickedTime);
    if (at === "") return void toast.error("Pick a date and time.");
    const youtube = chosen.filter((account) => account.platform === "youtube");
    const meta = chosen.filter((account) => account.platform === "instagram" || account.platform === "facebook" || account.platform === "linkedin");
    const current = video;
    start(async () => {
      const toastId = toast.loading(youtube.length && publishing ? "Uploading to YouTube…" : "Approving…", { description: "Keep this tab open until it finishes." });
      try {
        const youtubePostIds: string[] = [];
        if (youtube.length && publishing) {
          if (!current.videoUrl) throw new Error("The video link expired. Reload the page.");
          const file = await fetch(current.videoUrl).then((response) => { if (!response.ok) throw new Error("The video could not be loaded. Reload the page."); return response.blob(); });
          for (const account of youtube) youtubePostIds.push(await uploadToYouTube(file, account, current.posts.youtube.title, current.posts.youtube.description, current.id, at));
          toast.loading("Posting…", { id: toastId });
        }
        const result = await approveVideo({ videoId: current.id, posts: current.posts, accountIds: meta.map((account) => account.id), youtubePostIds, at });
        if (result.error) throw new Error(result.error);
        const parts = [result.posted && `posted to ${result.posted}`, result.scheduled && `scheduled for ${result.scheduled}`, result.drafts && `saved as drafts for ${result.drafts}`].filter(Boolean).join(", ");
        const skipped = youtube.length && !publishing ? " YouTube was skipped because publishing is paused." : "";
        if (result.failed?.length) toast.warning(`Approved, but ${result.failed.length} account${result.failed.length > 1 ? "s" : ""} failed: ${result.failed[0]}`, { id: toastId, description: undefined });
        else toast.success(`Approved: ${parts || "done"}.${skipped}`, { id: toastId, description: result.drafts ? "Publishing is paused, so nothing went out. Drafts are on the Posts page." : undefined });
        remove();
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "The video could not be approved.", { id: toastId, description: undefined });
      }
    });
  }

  function reject() {
    if (demo) { toast("Rejected. Claude will not reuse this topic."); return remove(); }
    const current = video;
    start(async () => {
      const result = await rejectVideo(current.id);
      if (result.error) return void toast.error(result.error);
      toast("Rejected. It is gone from the Inbox.");
      remove();
      router.refresh();
    });
  }

  function sendChanges(message: string) {
    const current = video;
    start(async () => {
      const result = await requestChanges(current.id, message);
      if (result.error) return void toast.error(result.error);
      toast.success("Saved for Claude. Write fix in the Claude chat that made this video: Claude reads these notes and sends the new version here.");
      changes.current?.close();
      remove();
      router.refresh();
    });
  }

  return (
    <>
      {header}
      <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="grid gap-2">
          {videos.map((entry) => <button key={entry.id} type="button" onClick={() => { setSelected(entry.id); setTab("instagram"); }} aria-pressed={entry.id === video.id}
            className={`grid w-full grid-cols-[54px_minmax(0,1fr)] items-center gap-3 rounded-[14px] border bg-panel p-2.5 text-left ${entry.id === video.id ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-muted"}`}>
            <Poster video={entry} width={54} />
            <span><b className="block text-[15px] leading-tight">{entry.title}</b>
              <span className="mt-1.5 flex flex-wrap items-center gap-2"><span className={`pill ${entry.score >= 90 ? "pill-ok" : "pill-wait"}`}>{entry.score} / 100</span><span className="text-[13px] text-muted">{entry.arrived}</span></span></span>
          </button>)}
        </div>

        <div className="grid items-start gap-5 2xl:grid-cols-[260px_minmax(0,1fr)] [&>*]:min-w-0">
          <div className="grid justify-items-center gap-3 sm:justify-items-start 2xl:sticky 2xl:top-5">
            <Poster video={video} width={260} />
            <p className="text-[13px] text-muted">{lookName(video.look)} look · {video.seconds} s · Hinglish voice</p>
            {video.cleanUrl && <a href={video.cleanUrl} className="text-[13px] font-semibold text-brand-300 hover:underline" download>Download the version without music</a>}
          </div>

          <div className="grid gap-4 [&>*]:min-w-0">
            <div>
              <h2 className="text-[clamp(1.375rem,2.4vw,1.875rem)] font-bold leading-tight">{video.title}</h2>
              <p className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-muted"><span>Made by Claude</span><span>{video.arrived}</span>{video.look > 0 && <span>Look {video.look}: {lookName(video.look)}</span>}</p>
            </div>

            <section className="card">
              <h3 className="mb-3 font-bold">Quality checks by Claude</h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Score label="Rubric" value={video.score ? `${video.score} / 100` : "Not scored"}><div className="mt-2 h-2 overflow-hidden rounded-full bg-line"><i className={`block h-full ${video.score < 90 ? "bg-human" : "bg-em"}`} style={{ width: `${video.score}%` }} /></div></Score>
                <Score label="Screens" value={String(video.screens)} note={`longest ${video.longest.toFixed(1)} s`} />
                <Score label="Voice takes" value={`${video.voiceTakes} of 2`} note="ElevenLabs" />
                <Score label="Facts" value={`${video.claims.length} sourced`} note="with sources below" />
              </div>
            </section>

            <section className="card">
              <h3 className="font-bold">Before you approve</h3>
              <p className="mb-2 mt-1 text-[13px] text-muted">Claude flagged these. Tick each one once you have checked it.</p>
              {video.confirm.map((item, index) => <label key={item} className="flex items-start gap-2.5 border-t border-line py-2 first-of-type:border-t-0">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-em" checked={Boolean(ticks[index])}
                  onChange={(event) => setChecked((all) => { const next = [...(all[video.id] ?? [])]; next[index] = event.target.checked; return { ...all, [video.id]: next }; })} />
                <span>{item}</span>
              </label>)}
              <details className="mt-2.5">
                <summary className="min-h-8 cursor-pointer font-semibold">Facts and sources ({video.claims.length})</summary>
                <dl className="mt-1.5">{video.claims.map(([fact, source]) => <div key={fact} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-line py-2 text-[15px] first:border-t-0"><dt>{fact}</dt><dd className="text-right text-sm text-muted">{source}</dd></div>)}</dl>
              </details>
            </section>

            <section className="card">
              <h3 className="mb-1.5 font-bold">Post text for each platform</h3>
              <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto border-b border-line px-1" role="tablist">
                {tabs.map(([key, label, marks]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                  className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 font-semibold ${tab === key ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
                  {marks.map((mark) => <PlatformMark key={mark} platform={mark} />)}{label}
                </button>)}
              </div>
              <Editor tab={tab} posts={video.posts} onChange={edit} />
            </section>

            <section className="card">
              <div className="mb-2.5 flex items-center justify-between gap-3"><h3 className="font-bold">Post to</h3><span className="text-[13px] text-muted">{chosen.length} of {accounts.length} accounts</span></div>
              <div className="grid gap-3">
                {postable.map((platform) => {
                  const group = accounts.filter((account) => account.platform === platform);
                  if (!group.length) return null;
                  const open = group.filter((account) => !account.signedOut), all = open.every((account) => pick[account.id]);
                  return <div key={platform} className="grid gap-2">
                    <div className="flex items-center justify-between text-sm font-semibold"><span className="flex items-center gap-2"><PlatformMark platform={platform} />{platformLabel(platform)}</span>
                      <button type="button" className="chip" onClick={() => setPicked((every) => ({ ...every, [video.id]: { ...pick, ...Object.fromEntries(open.map((account) => [account.id, !all])) } }))}>{all ? "None" : "All"}</button></div>
                    <div className="flex flex-wrap gap-2">{group.map((account) => <button key={account.id} type="button" disabled={account.signedOut} aria-pressed={Boolean(pick[account.id])} onClick={() => toggle(account.id)}
                      title={account.signedOut ? "Sign in again on the Accounts page" : account.handle}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-full border py-0 pl-1.5 pr-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${pick[account.id] ? "border-em bg-brand-50" : "border-line bg-canvas"}`}>
                      <span className={`grid size-7 place-items-center rounded-full text-xs font-bold text-em-ink ${account.brand === "pc" ? "bg-pk" : "bg-em"}`} aria-hidden>{account.brand === "pc" ? "PC" : "PS"}</span>
                      {account.name}{account.signedOut && " · signed out"}
                    </button>)}</div>
                  </div>;
                })}
              </div>
              <p className="mt-2.5 text-[13px] text-muted">{video.brand === "ps" ? "PropCompare accounts are off because this is a PropShort video." : "PropShort accounts are off because this is a PropCompare video."} LinkedIn posts use the LinkedIn tab's text. X and Threads are coming next: copy their text from the tabs above for now.</p>
            </section>

            <section className="card">
              <h3 className="mb-2.5 font-bold">When</h3>
              <div className="flex flex-wrap gap-2">{when.map(([key, label]) => <button key={key} type="button" className="chip" aria-pressed={timing === key} onClick={() => setTiming(key)}>{label}</button>)}</div>
              {timing === "pick" && <><label className="mt-3 block text-[13px] text-muted" htmlFor="pick-time">Date and time</label><input id="pick-time" type="datetime-local" value={pickedTime} onChange={(event) => setPickedTime(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-page p-3" /></>}
              <p className="mt-2.5 text-[13px] text-muted">{demo || publishing ? "Times are India time. YouTube gets the video now and makes it public at that time." : "Publishing is paused: approving saves Instagram, Facebook and LinkedIn posts as drafts and posts nothing."}</p>
            </section>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="go" loading={pending} disabled={!allChecked || chosen.length === 0} onClick={approve}>{timing === "now" ? "Approve and post" : "Approve and schedule"}</Button>
              <Button variant="secondary" disabled={pending} onClick={() => changes.current?.showModal()}>Ask Claude for changes</Button>
              <Button variant="danger" disabled={pending} onClick={reject}>Reject</Button>
              {!allChecked && <span className="text-[13px] text-muted">Tick the checks above to approve.</span>}
            </div>
          </div>
        </div>
      </div>
      <ChangesDialog key={video.id} dialog={changes} title={video.title} live={!demo} busy={pending} onSend={sendChanges} />
      {demo && <AddDialog dialog={adding} onAdd={add} />}
      {liveDialogs}
    </>
  );
}

function Header({ demo, connector, onAdd, onConnect }: { demo: boolean; connector: ClaudeConnector | null; onAdd: () => void; onConnect: () => void }) {
  return <header className="mb-6 flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
    <div><h1 className="page-title">Inbox</h1><p className="page-sub">Videos made by Claude. Watch, check, choose accounts, approve.</p></div>
    <div className="flex flex-wrap gap-2.5">
      {connector && <Button variant="secondary" onClick={onConnect}><Plug className="size-4" aria-hidden />
        {connector.connected ? "Claude connected" : "Connect Claude"}{connector.connected && <span className="size-2 rounded-full bg-em" aria-hidden />}</Button>}
      <Button variant="secondary" onClick={onAdd}>{demo ? "Add a video" : "Add a video from Claude"}</Button>
    </div>
  </header>;
}

function Empty({ demo, onAdd }: { demo: boolean; onAdd: () => void }) {
  return <div className="card px-5 py-10 text-center text-muted">
    <h2 className="section-title">All caught up</h2>
    <p className="mx-auto mt-1.5 max-w-xl">{demo ? "Every video is scheduled. New ones from Claude will appear here." : "Write go in your PropShort Project in claude.ai. When the video is ready, Claude sends it here for your approval."}</p>
    {!demo && <Button variant="secondary" className="mt-4" onClick={onAdd}>Add a video from Claude</Button>}
  </div>;
}

function Score({ label, value, note, children }: { label: string; value: string; note?: string; children?: ReactNode }) {
  return <div className="rounded-xl bg-raised p-3"><span className="text-sm text-muted">{label}</span><b className="block text-[22px] leading-tight">{value}</b>{note && <span className="text-[13px] text-muted">{note}</span>}{children}</div>;
}

function Editor({ tab, posts, onChange }: { tab: Tab; posts: InboxVideo["posts"]; onChange: (next: Partial<InboxVideo["posts"]>) => void }) {
  const field = "w-full rounded-lg border border-line bg-page p-3 text-base leading-normal";
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copied."), () => toast.error("Select the text and copy it by hand."));
  if (tab === "youtube") {
    const { title, description } = posts.youtube;
    return <>
      <label className="text-[13px] text-muted" htmlFor="yt-title">Title</label>
      <input id="yt-title" className={`${field} mt-1`} value={title} onChange={(event) => onChange({ youtube: { title: event.target.value, description } })} />
      <div className="mb-2.5 mt-1.5 flex justify-between text-[13px] text-muted"><span>Aim: {aim.youtube}</span><span className={title.length > limit.youtube ? "font-bold text-rose-700" : ""}>{title.length} / {limit.youtube}</span></div>
      <label className="text-[13px] text-muted" htmlFor="yt-description">Description</label>
      <textarea id="yt-description" className={`${field} mt-1 min-h-[120px] resize-y`} value={description} onChange={(event) => onChange({ youtube: { title, description: event.target.value } })} />
    </>;
  }
  const text = posts[tab], over = text.length > limit[tab];
  return <>
    <textarea aria-label={`${tabs.find(([key]) => key === tab)?.[1]} post text`} className={`${field} min-h-[190px] resize-y`} value={text} onChange={(event) => onChange({ [tab]: event.target.value })} />
    <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[13px] text-muted">
      <span>Aim: {aim[tab]}</span>
      <span><span className={over ? "font-bold text-rose-700" : ""}>{text.length} / {limit[tab]} characters</span>{(tab === "instagram" || tab === "linkedin") && ` · ${words(text)} words`}</span>
    </div>
    {!postable.includes(tab) && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-raised px-3 py-2 text-[13px] text-muted">
      <span>{platformLabel(tab)} posting is coming next. Copy this text and post it by hand for now.</span>
      <Button size="sm" variant="secondary" onClick={() => copy(text)}><Copy className="size-4" aria-hidden />Copy</Button>
    </div>}
  </>;
}

function ChangesDialog({ dialog, title, live, busy, onSend }: { dialog: RefObject<HTMLDialogElement | null>; title: string; live: boolean; busy: boolean; onSend: (message: string) => void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const message = `Changes for "${title}":\n${chosen.map((item) => `- ${item}`).join("\n") || "- (pick at least one)"}${notes ? `\n- ${notes}` : ""}\nFix only these, keep everything else, run the checks again and deliver the new mp4.`;
  return <dialog ref={dialog} className="m-auto w-[min(560px,calc(100vw-24px))] rounded-[18px] bg-panel p-0 text-ink shadow-[0_30px_80px_-20px_#000a] backdrop:bg-[#04140daa]">
    <form method="dialog" className="grid gap-3.5 p-[22px]">
      <h2 className="section-title">Ask Claude for changes</h2>
      <p className="text-[13px] text-muted">{live ? "Pick what is wrong. The portal keeps your notes for Claude: write fix in the Claude chat that made this video, and Claude reads them, remakes it and sends the new version here. This version leaves the Inbox." : "Pick what is wrong. Then write fix in the Claude chat that made this video: Claude reads your notes from the portal."}</p>
      <div className="flex flex-wrap gap-2">{issues.map((issue) => <label key={issue} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm ${chosen.includes(issue) ? "border-em bg-brand-50" : "border-line"}`}>
        <input type="checkbox" className="size-[18px] accent-em" checked={chosen.includes(issue)} onChange={(event) => setChosen((list) => event.target.checked ? [...list, issue] : list.filter((item) => item !== issue))} />{issue}
      </label>)}</div>
      <label className="text-[13px] text-muted" htmlFor="change-notes">Your notes</label>
      <textarea id="change-notes" className="min-h-[90px] w-full rounded-lg border border-line bg-page p-3" placeholder="For example: the number at 0:12 should count up slower" value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div><p className="text-[13px] text-muted">What Claude will read</p><pre className="mt-1.5 min-h-[60px] whitespace-pre-wrap rounded-lg bg-raised p-3 font-sans text-[15px] leading-snug">{message}</pre></div>
      <div className="flex flex-wrap gap-2.5">
        {live
          ? <Button variant="go" loading={busy} disabled={!chosen.length && notes.trim().length < 3} onClick={() => onSend(message)}>Send to Claude</Button>
          : <Button variant="go" onClick={() => toast.success("This is the demo. In the live portal the notes are saved for Claude: write fix in its chat.")}>Send to Claude</Button>}
        <Button variant="secondary" type="submit">Close</Button>
      </div>
    </form>
  </dialog>;
}

function AddDialog({ dialog, onAdd }: { dialog: RefObject<HTMLDialogElement | null>; onAdd: (title: string) => void }) {
  const [delivery, setDelivery] = useState("");
  const [file, setFile] = useState<File | null>(null);
  return <dialog ref={dialog} className="m-auto w-[min(560px,calc(100vw-24px))] rounded-[18px] bg-panel p-0 text-ink shadow-[0_30px_80px_-20px_#000a] backdrop:bg-[#04140daa]">
    <form method="dialog" className="grid gap-3.5 p-[22px]" onSubmit={() => { onAdd((delivery.split("\n").find((line) => line.trim()) ?? file?.name ?? "New video from Claude").replace(/^[#*\s]+/, "").slice(0, 80)); setDelivery(""); setFile(null); }}>
      <h2 className="section-title">Add a video from Claude</h2>
      <div className="rounded-[14px] border-2 border-dashed border-line p-[22px] text-center text-muted">
        <p className="font-bold text-ink">Drop the mp4 here</p><p className="mt-1 text-[13px]">or choose a file</p>
        <input type="file" accept="video/mp4" className="mt-2.5 max-w-full" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      </div>
      <label className="text-[13px] text-muted" htmlFor="delivery">Paste Claude&apos;s delivery message: the title, posts, facts and checks are filled in from it</label>
      <textarea id="delivery" className="min-h-[120px] w-full rounded-lg border border-line bg-page p-3" placeholder="Paste the whole delivery message here" value={delivery} onChange={(event) => setDelivery(event.target.value)} />
      <div className="flex flex-wrap gap-2.5"><Button variant="go" type="submit">Add to inbox</Button><Button variant="secondary" type="submit" formNoValidate onClick={(event) => { event.preventDefault(); dialog.current?.close(); }}>Cancel</Button></div>
      <p className="text-[13px] text-muted">Demo only. Later this happens by itself: the Claude project sends the video straight to this inbox.</p>
    </form>
  </dialog>;
}
