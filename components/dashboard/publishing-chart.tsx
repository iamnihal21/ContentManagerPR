"use client";

import { APP_NAME } from "@/lib/brand";

import { useState } from "react";

export type ChartTotals = {
  published: number;
  scheduled: number;
  drafts: number;
  platforms: Record<string, { published: number; failed: number }>;
};

const platforms = [["facebook", "Facebook"], ["instagram", "Instagram"], ["youtube", "YouTube"]];

const sample: ChartTotals = {
  published: 17, scheduled: 4, drafts: 3,
  platforms: {
    facebook: { published: 8, failed: 1 }, instagram: { published: 6, failed: 2 },
    youtube: { published: 3, failed: 0 },
  },
};

export function PublishingChart({ live }: { live: ChartTotals | null }) {
  const [showSample, setShowSample] = useState(false);
  const totals = showSample ? sample : live;
  const rows = platforms.map(([id, name]) => ({
    name, ...(totals?.platforms[id] ?? { published: 0, failed: 0 }),
  }));
  const scale = Math.max(1, ...rows.map(({ published, failed }) => published + failed));
  const cards = [
    { label: "Published posts", value: totals?.published },
    { label: "Scheduled posts", value: totals?.scheduled },
    { label: "Drafts", value: totals?.drafts },
  ];

  return (
    <section className="space-y-4" aria-labelledby="publishing-summary">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="publishing-summary" className="text-base font-semibold">Publishing summary</h2>
          <p className="mt-1 text-sm text-muted">{showSample ? "Demo data for testing" : `Based on your latest 50 ${APP_NAME} records`}</p>
        </div>
        <div className="inline-flex rounded-lg bg-panel p-1" role="group" aria-label="Analytics data source">
          {[false, true].map((isSample) => <button key={String(isSample)} type="button"
            aria-pressed={showSample === isSample} onClick={() => setShowSample(isSample)}
            className={`min-h-9 rounded-md px-3 text-sm font-medium ${showSample === isSample ? "bg-canvas text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
            {isSample ? "Sample data" : "Workspace data"}
          </button>)}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map(({ label, value }) => (
          <div key={label} className="stat-tile">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value ?? "—"}</p>
          </div>
        ))}
      </div>
      {totals ? <div className="table-wrap">
        <table className="data-table min-w-[560px]">
          <thead><tr><th scope="col">Platform</th><th scope="col" className="num">Published</th><th scope="col" className="num">Failed</th><th scope="col" className="w-1/2"><span className="sr-only">Share of attempts</span></th></tr></thead>
          <tbody>
            {rows.map(({ name, published, failed }) => (
              <tr key={name}>
                <th scope="row" className="font-medium">{name}</th>
                <td className="num">{published}</td>
                <td className={`num ${failed ? "text-rose-700" : "text-muted"}`}>{failed}</td>
                <td><div aria-hidden="true" className="flex h-1.5 overflow-hidden rounded-full bg-raised">
                  <span className="bg-brand-400" style={{ width: `${100 * published / scale}%` }} />
                  <span className="bg-rose-400" style={{ width: `${100 * failed / scale}%` }} />
                </div></td>
              </tr>
            ))}
            {rows.every(({ published, failed }) => published + failed === 0) &&
              <tr><td colSpan={4} className="text-center text-muted">Publishing results will appear here after your first attempt. Select Sample data to preview.</td></tr>}
          </tbody>
        </table>
      </div> : <p className="rounded-xl bg-panel p-5 text-sm text-muted">Workspace data is unavailable. Select Sample data to preview the results.</p>}
    </section>
  );
}
