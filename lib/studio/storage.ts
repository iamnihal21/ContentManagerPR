import { presignS3 } from "@/lib/studio/sigv4";

// Where finished videos live: a private Backblaze B2 bucket (free for the first 10 GB, no 50 MB file limit), reached
// with short-lived signed links. Claude uploads to it, the Inbox plays from it, and Instagram and Facebook fetch
// from it when the owner approves. The keys stay on the server (Vercel settings).
//
//   B2_S3_ENDPOINT      the bucket's endpoint, for example s3.us-west-004.backblazeb2.com
//   B2_BUCKET           the bucket's name
//   B2_KEY_ID           the application key's keyID
//   B2_APPLICATION_KEY  the application key itself

export class StorageNotReady extends Error {
  constructor() { super("Video storage is not set up yet: add the four B2_ settings in Vercel, then redeploy."); }
}

function config() {
  const host = (process.env.B2_S3_ENDPOINT ?? "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const bucket = (process.env.B2_BUCKET ?? "").trim();
  const keyId = (process.env.B2_KEY_ID ?? "").trim();
  const secret = (process.env.B2_APPLICATION_KEY ?? "").trim();
  const region = /^s3\.([^.]+)\./.exec(host)?.[1] ?? "";
  return host && bucket && keyId && secret && region ? { host, bucket, keyId, secret, region } : null;
}

export const storageReady = () => Boolean(config());

/** The host Claude's sandbox uploads to: it must be in claude.ai's allowed domains. */
export const storageHost = () => config()?.host ?? "";

/** A signed link to one object, valid for the given seconds. */
export function signedLink(method: "GET" | "PUT" | "HEAD" | "DELETE", key: string, seconds: number) {
  const settings = config();
  if (!settings) throw new StorageNotReady();
  return presignS3({ method, host: settings.host, path: `/${settings.bucket}/${key}`, region: settings.region, keyId: settings.keyId, secret: settings.secret, expires: seconds });
}

/** The object's size in bytes and its type, or size 0 when it is not there. */
export async function objectInfo(key: string) {
  const response = await fetch(signedLink("HEAD", key, 300), { method: "HEAD", cache: "no-store" });
  if (response.status === 404) return { size: 0, type: "" };
  if (!response.ok) throw new Error(`Video storage answered ${response.status}. Check the B2 settings.`);
  return { size: Number(response.headers.get("content-length") ?? 0), type: (response.headers.get("content-type") ?? "").split(";")[0].trim() };
}

/** The object's size in bytes, or 0 when it is not there. */
export async function objectSize(key: string) {
  return (await objectInfo(key)).size;
}

/** Deletes one object. Deleting one that is already gone is fine. */
export async function deleteObject(key: string) {
  const response = await fetch(signedLink("DELETE", key, 300), { method: "DELETE", cache: "no-store" });
  if (!response.ok && response.status !== 404) throw new Error(`Video storage refused to delete (${response.status}).`);
}
