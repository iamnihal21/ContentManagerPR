// Starts the portal and (when the portal's scheduler is set up) the post publisher together.
// Ctrl+C stops all of them. Add --dev while developing.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
const dev = process.argv.includes("--dev"), env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
// The publisher needs both: without Supabase it exits at once, which would stop everything else.
const set = (name) => Boolean(process.env[name]) || new RegExp(`^${name}=.+`, "m").test(env);
const scheduler = set("CRON_SECRET") && set("NEXT_PUBLIC_SUPABASE_URL");
const tasks = [["portal", dev ? "dev" : "start"], ...(scheduler ? [["posts", "worker"]] : [])];
const children = tasks.map(([name, script]) => {
  const child = spawn("npm", ["run", "--silent", script], { stdio: ["ignore", "pipe", "pipe"], detached: true });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => process.stdout.write(String(chunk).replace(/^(?=.)/gm, `[${name}] `)));
  child.on("exit", (code) => { if (!stopping) { console.log(`[${name}] stopped (${code}). Stopping the rest.`); stop(code ?? 1); } });
  return child;
});
let stopping = false;
function stop(code = 0) {
  if (stopping) return; stopping = true;
  for (const child of children) try { process.kill(-child.pid, "SIGTERM"); } catch { /* already gone */ }
  setTimeout(() => process.exit(code), 3000);
}
process.on("SIGINT", () => stop()); process.on("SIGTERM", () => stop());
