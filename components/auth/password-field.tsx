"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export const inputClass = "mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-brand-500 aria-invalid:border-rose-500";

export function PasswordField({ label, name, autoComplete, invalid }: { label: string; name: string; autoComplete: string; invalid?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="block text-xs font-semibold text-secondary">{label}
      <span className="relative block">
        <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} aria-invalid={invalid || undefined} className={`${inputClass} pr-11`} />
        <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}
          className="absolute right-1 top-1/2 mt-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-faint hover:text-ink">
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </span>
    </label>
  );
}
