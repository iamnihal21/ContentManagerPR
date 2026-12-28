/** Views are grouped into days in this time zone, and the daily jobs run at 09:00 and 23:30 here. */
export const reportTimeZone = "Asia/Kolkata";

/** Calendar date (YYYY-MM-DD) in the report time zone. */
export function reportDate(at = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: reportTimeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}
