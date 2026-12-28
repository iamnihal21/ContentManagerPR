"use client";

import { useEffect, useRef, useState } from "react";

const short = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** One emerald line with a soft fill, redrawn to fit its card. Points are oldest first. */
export function LineChart({ points, label, height = 240 }: { points: { label: string; value: number }[]; label: string; height?: number }) {
  const box = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (points.length < 2) return <p className="mt-4 rounded-xl bg-raised p-4 text-sm text-muted">Not enough days measured yet to draw a line.</p>;
  const max = Math.max(1, ...points.map((point) => point.value)) * 1.1, pad = 40, bottom = 26;
  const x = (index: number) => pad + index * (width - pad - 8) / (points.length - 1);
  const y = (value: number) => height - bottom - (value / max) * (height - 40);
  const line = points.map((point, index) => `${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(" ");
  const last = points.at(-1)!;

  return (
    <svg ref={box} className="block w-full" style={{ height }} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}. Latest ${short.format(last.value)}.`}>
      {[0, 0.5, 1].map((step) => <g key={step}>
        <line x1={pad} x2={width} y1={y(max / 1.1 * step)} y2={y(max / 1.1 * step)} stroke="var(--color-line)" />
        <text x="0" y={y(max / 1.1 * step) + 4} fontSize="12" fill="var(--color-muted)">{short.format(max / 1.1 * step)}</text>
      </g>)}
      <polygon points={`${x(0)},${height - bottom} ${line} ${x(points.length - 1)},${height - bottom}`} fill="var(--color-em)" opacity=".14" />
      <polyline points={line} fill="none" stroke="var(--color-em)" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map((point, index) => <circle key={point.label} cx={x(index)} cy={y(point.value)} r={index === points.length - 1 ? 4.5 : 10} fill={index === points.length - 1 ? "var(--color-em)" : "transparent"}>
        <title>{`${point.label}: ${point.value.toLocaleString("en-IN")}`}</title>
      </circle>)}
      <text x={pad} y={height - 6} fontSize="12" fill="var(--color-muted)">{points[0].label}</text>
      <text x={width - 8} y={height - 6} fontSize="12" fill="var(--color-muted)" textAnchor="end">{last.label}</text>
    </svg>
  );
}
