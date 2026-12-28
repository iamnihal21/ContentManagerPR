/** Page placeholder shown by route-level loading.tsx files while server data loads. */
export function PageSkeleton({ label, tiles = 0, rows = 6 }: { label: string; tiles?: number; rows?: number }) {
  return (
    <div className="space-y-6" role="status" aria-label={label}>
      <div className="space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-md bg-raised" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-md bg-panel" />
      </div>
      {tiles > 0 && <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: tiles }, (_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-panel" />)}
      </div>}
      <div className="table-wrap">
        <div className="h-10 bg-panel" />
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-4 border-t border-line px-4 py-4">
            <div className="h-4 flex-[2] animate-pulse rounded bg-raised" />
            <div className="h-4 flex-1 animate-pulse rounded bg-panel" />
            <div className="h-4 flex-1 animate-pulse rounded bg-panel" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-raised" />
          </div>
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
