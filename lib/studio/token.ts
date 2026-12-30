import { createHash, randomBytes } from "node:crypto";

// The claude.ai connector key. It is part of the connector address the owner pastes into claude.ai, shown once;
// the portal keeps only its hash. Whoever has it can add videos to the Inbox, and nothing else.

const pattern = /^pcc_[A-Za-z0-9_-]{43}$/;

export function newConnectorKey() {
  return `pcc_${randomBytes(32).toString("base64url")}`;
}

export function hashConnectorKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

/** The key, if this looks like one. Anything else is ignored before any database lookup. */
export function readConnectorKey(value: string | null | undefined) {
  return value && pattern.test(value) ? value : null;
}
