import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export type BadgeVariant = "online" | "offline" | "degraded" | "stub" | "checking" | "neutral";

const VARIANTS: Record<BadgeVariant, string> = {
  online: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  offline: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  degraded: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  stub: "border-slate-600/40 bg-slate-600/15 text-slate-400",
  checking: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  neutral: "border-border bg-panelhover text-muted",
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
