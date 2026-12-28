const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
export const formatNumber = (value: number | undefined) => value === undefined ? "—" : number.format(value);
export const formatPercent = (value: number | undefined) => value === undefined ? "—" : `${(value * 100).toFixed(1)}%`;

export type ColumnDatum = { label: string; value: number; detail: string };

/** Single-series column chart. Each column's full height is the hover target; the table view carries the same numbers. */
export function ColumnChart({ title, description, data, unit }: { title: string; description?: string; data: ColumnDatum[]; unit: string }) {
  const max = Math.max(0, ...data.map(({ value }) => value));
  const ticks = data.length > 1 ? [data[0], data[Math.floor((data.length - 1) / 2)], data.at(-1)!] : data;
  return <figure className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
    <figcaption>
      <h3 className="font-semibold">{title}</h3>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </figcaption>
    {max === 0 ? <p className="mt-6 rounded-xl bg-raised p-4 text-sm text-muted">No {unit} recorded in this period yet.</p> : <>
      <div className="mt-5 flex items-start gap-3">
        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-faint">{formatNumber(max)}</span>
        <div className="relative h-40 flex-1 border-b border-line">
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-line-soft" aria-hidden />
          <div className="flex h-full items-end gap-[2px]" role="img" aria-label={`${title}. Highest value ${formatNumber(max)} ${unit}.`}>
            {data.map((datum) => <div key={datum.label} title={datum.detail} className="group flex h-full min-w-0 flex-1 items-end hover:bg-raised">
              <div className="w-full rounded-t-[4px] bg-chart group-hover:brightness-125" style={{ height: datum.value ? `max(2px, ${100 * datum.value / max}%)` : 0 }} />
            </div>)}
          </div>
        </div>
      </div>
      <div className="ml-[3.25rem] mt-2 flex justify-between text-xs tabular-nums text-faint">{ticks.map((tick) => <span key={tick.label}>{tick.label}</span>)}</div>
    </>}
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-brand-300">Show as table</summary>
      <table className="mt-2 w-full text-left">
        <thead className="text-secondary"><tr><th scope="col" className="py-1">Date</th><th scope="col" className="py-1 text-right">{unit[0].toUpperCase() + unit.slice(1)}</th></tr></thead>
        <tbody className="divide-y divide-line-soft">{data.map((datum) => <tr key={datum.label}><td className="py-1">{datum.label}</td><td className="py-1 text-right tabular-nums">{formatNumber(datum.value)}</td></tr>)}</tbody>
      </table>
    </details>
  </figure>;
}

export type MeterRow = { label: string; value?: number; display: string; note?: string; highlight?: boolean };

/** Name, bar and figure per row, bars aligned. The highlighted row gets a text badge, never color alone. */
export function MeterList({ title, description, rows, empty }: { title: string; description?: string; rows: MeterRow[]; empty?: string }) {
  const max = Math.max(0, ...rows.map(({ value }) => value ?? 0));
  return <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
    <h3 className="font-semibold">{title}</h3>
    {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    {empty ? <p className="mt-4 rounded-xl bg-raised p-4 text-sm text-muted">{empty}</p> :
      <ul className="mt-4 divide-y divide-line-soft">
        {rows.map((row) => <li key={row.label} title={`${row.label}: ${row.display}${row.note ? ` (${row.note})` : ""}`}
          className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2.5 text-sm sm:grid-cols-[8rem_minmax(0,1fr)_9.5rem]">
          <span className="font-medium text-secondary">{row.label}{row.highlight && <span className="ml-2 rounded-md bg-accent/10 px-1.5 py-0.5 text-xs font-semibold text-accent">Best</span>}</span>
          <div aria-hidden className="order-last col-span-2 h-2 rounded-full bg-raised sm:order-none sm:col-span-1">
            {row.value ? <div className="h-full rounded-full bg-chart" style={{ width: `max(4px, ${100 * row.value / max}%)` }} /> : null}
          </div>
          <span className="text-right text-ink">{row.display}{row.note && <span className="block text-xs text-faint">{row.note}</span>}</span>
        </li>)}
      </ul>}
  </section>;
}

export type DonutPart = { label: string; value: number };
const donutColors = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];

/**
 * Part-to-whole for a few parts. Only three parts get a colour (the palette is validated for three
 * together); the rest fold into a grey "Other". The legend lists every part with its figure and share,
 * so colour is never the only way to read a slice.
 */
export function DonutChart({ title, description, parts, unit, centerLabel }: { title: string; description?: string; parts: DonutPart[]; unit: string; centerLabel: string }) {
  const sorted = parts.filter((part) => part.value > 0).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const total = sorted.reduce((sum, part) => sum + part.value, 0);
  const shown = sorted.slice(0, 3), rest = sorted.slice(3);
  const slices = [...shown.map((part, index) => ({ ...part, color: donutColors[index] })),
    ...(rest.length ? [{ label: `Other (${rest.length})`, value: rest.reduce((sum, part) => sum + part.value, 0), color: "var(--series-other)" }] : [])];
  let offset = 0;
  return <figure className="rounded-xl border border-line bg-panel p-4 sm:p-5">
    <figcaption><h3 className="font-semibold">{title}</h3>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</figcaption>
    {slices.length < 2 ? <p className="mt-4 rounded-lg bg-raised p-4 text-sm text-muted">A split needs at least two {unit} with data. Everything so far comes from {slices[0]?.label ?? "no one"}.</p> :
      <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative size-40 shrink-0">
          <svg viewBox="0 0 36 36" className="size-full -rotate-90" role="img" aria-label={`${title}: ${slices.map((slice) => `${slice.label} ${Math.round(100 * slice.value / total)}%`).join(", ")}`}>
            <circle cx="18" cy="18" r="15.9155" fill="none" stroke="var(--color-raised)" strokeWidth="4" />
            {slices.map((slice) => {
              const length = 100 * slice.value / total, start = offset;
              offset += length;
              return <circle key={slice.label} cx="18" cy="18" r="15.9155" fill="none" stroke={slice.color} strokeWidth="4"
                strokeDasharray={`${Math.max(0, length - 0.8)} ${100 - Math.max(0, length - 0.8)}`} strokeDashoffset={-start} className="hover:opacity-80">
                <title>{`${slice.label}: ${formatNumber(slice.value)} ${unit} (${Math.round(100 * slice.value / total)}%)`}</title>
              </circle>;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <span className="num text-2xl font-medium">{formatNumber(total)}</span><span className="eyebrow">{centerLabel}</span>
          </div>
        </div>
        <ul className="w-full min-w-0 flex-1 divide-y divide-line-soft text-sm">
          {slices.map((slice) => <li key={slice.label} className="flex items-center gap-3 py-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: slice.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-secondary">{slice.label}</span>
            <span className="num text-ink">{formatNumber(slice.value)}</span>
            <span className="num w-12 text-right text-faint">{Math.round(100 * slice.value / total)}%</span>
          </li>)}
        </ul>
      </div>}
  </figure>;
}
