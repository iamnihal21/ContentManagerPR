import { demoAccountDetails } from "@/lib/demo/portal";
import { demoInbox } from "@/lib/demo/inbox";
import { samplePublishing } from "@/lib/demo/mode";

/** The six video looks of the PropShort Studio project, by number. */
export const looks: Record<number, string> = { 1: "Map and route", 2: "Luxury night", 3: "NRI journey", 4: "City at street level", 5: "Safety check", 6: "Land and plots" };

/** One finished video from the Claude project, waiting for approval. */
export type InboxVideo = {
  id: string;
  title: string;
  look: number;
  seconds: number;
  /** Claude's own rubric score out of 100. */
  score: number;
  screens: number;
  /** Longest screen, in seconds. */
  longest: number;
  voiceTakes: number;
  arrived: string;
  brand: "ps" | "pc";
  /** Drawn stand-in for the video's first frame. */
  poster: { scene: "towers" | "map"; sky: [string, string]; accent: string; number: string; caption: string; lines: string[] };
  /** Things Claude asks a person to check before the video goes out. */
  confirm: string[];
  claims: [fact: string, source: string][];
  posts: { instagram: string; youtube: { title: string; description: string }; linkedin: string; x: string; threads: string };
};

export type InboxAccount = { id: string; platform: string; name: string; handle: string; brand: "ps" | "pc"; signedOut: boolean };

/**
 * Videos waiting for approval. Only the demo has any so far: delivery from the Claude project to the
 * portal (upload, then the custom connector) is the next piece of work.
 */
export async function inboxVideos(): Promise<InboxVideo[]> {
  return samplePublishing() ? demoInbox : [];
}

export async function inboxCount() {
  return (await inboxVideos()).length;
}

export async function inboxAccounts(): Promise<InboxAccount[]> {
  if (!samplePublishing()) return [];
  return demoAccountDetails.map((account) => ({ id: account.id, platform: account.platform, name: account.display_name, handle: account.handle, brand: account.brand, signedOut: Boolean(account.signedOut) }));
}
