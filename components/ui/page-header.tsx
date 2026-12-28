import type { ReactNode } from "react";

/** The big title row at the top of every page, with optional actions on the right. */
export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return <header className="mb-6 flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
    <div className="min-w-0"><h1 className="page-title">{title}</h1>{description && <p className="page-sub max-w-3xl">{description}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </header>;
}
