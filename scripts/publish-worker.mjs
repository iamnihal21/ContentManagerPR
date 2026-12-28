import { setTimeout as delay } from "node:timers/promises";

const { CRON_SECRET, NEXT_PUBLIC_APP_URL } = process.env;
if (!CRON_SECRET || !NEXT_PUBLIC_APP_URL) {
  console.error("Set CRON_SECRET and NEXT_PUBLIC_APP_URL before starting the publishing worker.");
  process.exit(1);
}

const endpoint = new URL("/api/cron/publish", NEXT_PUBLIC_APP_URL);
const metricsEndpoint = new URL("/api/cron/metrics", NEXT_PUBLIC_APP_URL);
console.log(`Checking the publishing queue at ${endpoint.origin} every minute, and saving post views at 09:00 and 23:30 IST.`);

// Must match lib/report-time.ts. A slot missed while the worker was off runs once when it comes back the same day.
const metricSlots = ["09:00", "23:30"];
const doneSlots = new Set();
function istNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
// Runs in the background so a slow views run never delays publishing.
function collectMetricsOnSchedule() {
  const { date, time } = istNow();
  const slot = metricSlots.filter((item) => item <= time).at(-1);
  if (!slot || doneSlots.has(`${date} ${slot}`)) return;
  doneSlots.add(`${date} ${slot}`);
  fetch(metricsEndpoint, { headers: { Authorization: `Bearer ${CRON_SECRET}` }, redirect: "error", signal: AbortSignal.timeout(310_000) })
    .then(async (response) => console.log(`Views ${date} ${slot} IST: HTTP ${response.status} ${await response.text()}`))
    .catch(() => { doneSlots.delete(`${date} ${slot}`); console.error("Could not save views. Will retry next minute."); });
}

while (true) {
  collectMetricsOnSchedule();
  try {
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
      redirect: "error",
      signal: AbortSignal.timeout(125_000),
    });
    if (response.status === 401) {
      console.error("The server rejected CRON_SECRET. Confirm both processes use the same value.");
      process.exit(1);
    }
    if (!response.ok) console.error(`Publishing worker returned HTTP ${response.status}.`);
  } catch {
    console.error("Could not reach the publishing worker. Check that Next.js is running.");
  }
  try {
    // Keeps the stored post metrics behind Account performance fresh.
    await fetch(new URL("/api/cron/metrics", NEXT_PUBLIC_APP_URL), {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
      redirect: "error",
      signal: AbortSignal.timeout(125_000),
    });
  } catch {
    console.error("Could not refresh post metrics.");
  }
  await delay(60_000);
}
