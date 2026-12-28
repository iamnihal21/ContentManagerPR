import assert from "node:assert/strict";
import test from "node:test";
import { reportDate } from "./report-time.ts";

test("uses the IST calendar day, not the UTC one", () => {
  assert.equal(reportDate(new Date("2026-12-11T18:00:00Z")), "2026-12-11"); // 23:30 IST
  assert.equal(reportDate(new Date("2026-12-11T19:00:00Z")), "2026-12-12"); // 00:30 IST next day
  assert.equal(reportDate(new Date("2026-12-11T03:30:00Z")), "2026-12-11"); // 09:00 IST
});
