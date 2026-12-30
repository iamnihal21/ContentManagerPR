/** Types and labels for the Inbox, safe to use in the browser. The data comes from lib/inbox-data.ts. */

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
  /** Real videos: short-lived links to the file, its first frame and the version without music. */
  videoUrl?: string;
  posterUrl?: string;
  cleanUrl?: string;
  sizeBytes?: number;
  /** Sample videos: a drawn stand-in for the first frame. */
  poster?: { scene: "towers" | "map"; sky: [string, string]; accent: string; number: string; caption: string; lines: string[] };
  /** Things Claude asks a person to check before the video goes out. */
  confirm: string[];
  claims: [fact: string, source: string][];
  posts: { instagram: string; youtube: { title: string; description: string }; linkedin: string; x: string; threads: string };
};

export type InboxAccount = { id: string; platform: string; name: string; handle: string; brand: "ps" | "pc"; signedOut: boolean; projectId?: string };

/** The claude.ai connector, as the Inbox shows it. Null in the demo. */
export type ClaudeConnector = {
  connected: boolean; lastUsed: string | null;
  /** The studio migrations are not applied yet. */
  setupNeeded: boolean;
  /** The four B2_ video storage settings are in place. */
  storageReady: boolean;
  /** The storage host claude.ai's code sandbox must be allowed to reach. */
  storageHost: string;
};
