import type { ButtonHTMLAttributes } from "react";
import { LoaderCircle } from "lucide-react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary: black. go: emerald, for approve and publish. */
  variant?: "primary" | "go" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  /** Shows a spinner in place of the first icon and blocks clicks. */
  loading?: boolean;
};

export const buttonClass = (variant: NonNullable<ButtonProps["variant"]> = "primary", size: NonNullable<ButtonProps["size"]> = "md") => {
  const variants = {
    primary: "border border-ink bg-ink text-page hover:bg-secondary",
    go: "border border-em bg-em font-bold text-em-ink hover:brightness-105",
    secondary: "border border-line bg-canvas text-ink hover:border-muted",
    ghost: "bg-transparent text-muted hover:bg-raised hover:text-ink",
    danger: "border border-line bg-canvas text-rose-700 hover:border-rose-400",
  };
  const sizes = { sm: "min-h-9 px-3 text-sm", md: "min-h-11 px-[18px] text-[15px]" };
  return `inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${sizes[size]}`;
};

export function Button({ className = "", variant = "primary", size = "md", type = "button", loading = false, disabled, children, ...props }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={`${buttonClass(variant, size)} ${className}`} {...props}>
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
