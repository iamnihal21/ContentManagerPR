"use client";

import { useEffect, useRef, useState } from "react";
import type { InboxVideo } from "@/lib/inbox";

const towers: [x: number, y: number, width: number][] = [[4, 96, 16], [22, 70, 14], [38, 84, 12], [52, 52, 18], [72, 78, 13], [86, 90, 14]];
const stops: [x: number, y: number][] = [[22, 132], [48, 138], [70, 128], [86, 108]];

/**
 * A video's 9:16 frame. Real videos from the studio play here from 80 px wide, with their first frame as the cover.
 * Sample videos show a drawn stand-in with the words and a preview button.
 */
export function Poster({ video, width }: { video: InboxVideo; width: number }) {
  if (video.poster) return <DrawnPoster video={video} poster={video.poster} width={width} />;
  const detailed = width > 80;
  const style = { width, aspectRatio: "9 / 16", borderRadius: detailed ? 18 : 8, boxShadow: detailed ? "0 18px 40px -18px #0008" : undefined };
  if (detailed && video.videoUrl) {
    return <video key={video.videoUrl} src={video.videoUrl} poster={video.posterUrl} controls playsInline preload="metadata" aria-label={`Play ${video.title}`} className="shrink-0 bg-black object-cover" style={style} />;
  }
  return <div className="relative shrink-0 overflow-hidden bg-black text-white" style={style}>
    {video.posterUrl ? <img src={video.posterUrl} alt="" className="size-full object-cover" /> : <span className="absolute inset-0 grid place-items-center bg-[linear-gradient(#0b0f0d,#04140d)] p-1 text-center text-[10px] font-bold">{detailed ? video.title : ""}</span>}
  </div>;
}

function DrawnPoster({ video, poster, width }: { video: InboxVideo; poster: NonNullable<InboxVideo["poster"]>; width: number }) {
  const unit = width / 10, detailed = width > 80;
  const [line, setLine] = useState(-1);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);

  function play() {
    setLine(0);
    clearInterval(timer.current);
    let index = 0;
    timer.current = setInterval(() => {
      index++;
      if (index >= poster.lines.length) { clearInterval(timer.current); setLine(-1); return; }
      setLine(index);
    }, 1400);
  }
  const playing = line >= 0, gradient = `g-${video.id}-${width}`, glass = `t-${video.id}-${width}`;

  return (
    <div className="relative shrink-0 overflow-hidden bg-black text-white" style={{ width, aspectRatio: "9 / 16", borderRadius: detailed ? 18 : 8, fontSize: unit, boxShadow: detailed ? "0 18px 40px -18px #0008" : undefined }}>
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 178" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={poster.sky[0]} /><stop offset="1" stopColor={poster.sky[1]} /></linearGradient>
          <linearGradient id={glass} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset="1" stopColor="#fff" stopOpacity=".04" /></linearGradient>
        </defs>
        <rect width="100" height="178" fill={`url(#${gradient})`} />
        {poster.scene === "map" ? <>
          <circle cx="50" cy="118" r="62" fill={poster.accent} opacity=".08" />
          <path d="M8 140 C30 120 50 150 70 128 S95 112 98 96" stroke={poster.accent} strokeWidth="1.4" fill="none" strokeDasharray="3 3" />
          {stops.map(([x, y], index) => <circle key={x} cx={x} cy={y} r={index === 3 ? 4 : 2.4} fill={index === 3 ? poster.accent : "#fff"} />)}
          <rect x="0" y="150" width="100" height="28" fill="#000" opacity=".35" />
        </> : towers.map(([x, y, w], tower) => <g key={x}>
          <rect x={x} y={y} width={w} height={178 - y} fill={`url(#${glass})`} />
          {Array.from({ length: Math.floor((178 - y) / 9) }, (_, row) => Array.from({ length: Math.floor(w / 5) }, (_, column) =>
            (row * 7 + column * 3 + tower) % 4 === 0 ? <rect key={`${row}-${column}`} x={x + 2 + column * 5} y={y + 4 + row * 9} width="2" height="3" fill={poster.accent} opacity=".85" /> : null))}
        </g>)}
      </svg>
      {detailed && <>
        <div className="absolute left-[8%] top-[6%] flex items-center gap-[5px] font-extrabold tracking-tight" style={{ fontSize: unit * 0.9 }}><i className="inline-block size-[1.1em] rounded bg-em" />PropShort</div>
        <div className="absolute inset-x-[8%] top-[16%] font-extrabold leading-[1.05] [text-shadow:0_2px_10px_#0009]" style={{ fontSize: unit * 1.25 }}>{poster.caption}</div>
        <div className="absolute inset-x-[8%] top-[42%] font-extrabold leading-none [text-shadow:0_3px_14px_#000a]" style={{ fontSize: unit * Math.min(2.4, 15 / poster.number.length), color: poster.accent }}>{poster.number}</div>
        {playing && <div className="absolute inset-x-[8%] bottom-[9%] rounded-lg bg-black/70 px-2 py-1.5 text-center font-semibold leading-tight" style={{ fontSize: unit * 0.85 }} aria-live="polite">{poster.lines[line]}</div>}
        <div className="absolute bottom-0 left-0 h-[3px] bg-em transition-[width] ease-linear" style={{ width: playing ? "100%" : 0, transitionDuration: playing ? `${poster.lines.length * 1.4}s` : "0s" }} />
        {!playing && <button type="button" onClick={play} aria-label={`Play a preview of ${video.title}`} className="absolute bottom-[8%] right-[8%] grid size-12 place-items-center rounded-full bg-white/90 hover:bg-white">
          <svg viewBox="0 0 24 24" className="ml-[3px] size-[22px]" aria-hidden><path d="M6 4l14 8-14 8z" fill="#04140d" /></svg>
        </button>}
      </>}
    </div>
  );
}
