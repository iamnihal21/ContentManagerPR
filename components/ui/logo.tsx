import { APP_NAME } from "@/lib/brand";

/** Propcast mark: one post (the dot) fanning out to three channels. Same drawing as app/icon.svg. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="8" fill="#00a86b" />
      <circle cx="9.5" cy="16" r="3.2" fill="#04140d" />
      <path d="M12.5 16C16.5 16 17 9.5 23.5 9.5M12.5 16H24M12.5 16C16.5 16 17 22.5 23.5 22.5" fill="none" stroke="#04140d" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return <span className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-ink"><LogoMark size={28} />{APP_NAME}</span>;
}
