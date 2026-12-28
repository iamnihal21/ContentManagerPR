export function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  if (typeof error === "string") return error;
  return "Unknown error";
}

/** Message for a failed browser request: fetch throws TypeError when the network is down. */
export function requestErrorMessage(error: unknown, fallback: string) {
  if (error instanceof TypeError) return "Network error. Check your connection and try again.";
  return error instanceof Error && error.message ? error.message : fallback;
}
