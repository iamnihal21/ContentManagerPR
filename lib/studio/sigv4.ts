import { createHash, createHmac } from "node:crypto";

// Presigned S3 links (AWS Signature Version 4, query-string form). Backblaze B2 speaks the S3 API, so the portal
// signs links to it with this instead of a large SDK. Pure and tested in studio.test.ts against AWS's own example.

const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const hmac = (key: Buffer | string, value: string) => createHmac("sha256", key).update(value).digest();

export type PresignInput = {
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  host: string;
  /** The object's path, starting with "/" (for B2: /<bucket>/<key>). */
  path: string;
  region: string;
  keyId: string;
  secret: string;
  /** Seconds the link works, 1 to 604800 (7 days). */
  expires: number;
  now?: Date;
};

export function presignS3(input: PresignInput) {
  const amzDate = (input.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${input.region}/s3/aws4_request`;
  const query = Object.entries({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${input.keyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.max(1, Math.min(604800, Math.floor(input.expires)))),
    "X-Amz-SignedHeaders": "host",
  }).map(([name, value]) => `${encode(name)}=${encode(value)}`).sort().join("&");
  const path = input.path.split("/").map(encode).join("/");
  const canonical = [input.method, path, query, `host:${input.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${input.secret}`, day), input.region), "s3"), "aws4_request");
  return `https://${input.host}${path}?${query}&X-Amz-Signature=${createHmac("sha256", key).update(toSign).digest("hex")}`;
}
