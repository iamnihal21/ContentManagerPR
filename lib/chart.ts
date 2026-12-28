/** Running totals to amounts per day: the first day is dropped, as it has nothing to compare with. */
export function perDay(daily: { day: string; views: number }[]) {
  return daily.slice(1).map((row, index) => ({ label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(row.day)), value: Math.max(0, row.views - daily[index].views) }));
}

/** A post time as people in India read it, e.g. "Tue, 30 Dec, 7:30 pm". */
export const istTime = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
export const istDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
export const istClock = (iso: string) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
