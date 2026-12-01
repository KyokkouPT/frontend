import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone =
  | "default"
  | "accent"
  | "ok"
  | "warn"
  | "danger"
  | "free"
  | "muted"
  | "outline";

/**
 * 角标。
 *
 * 用「实色浅底 + 实色前景」而不是 bg-accent/12 这类 alpha 叠加：
 * 半透明叠在 surface-2 / surface-3 上对比度会漂移，实测亮色主题下掉到
 * 3.7~4.4，11px 小字不达标。每对 soft/solid 都在两套主题里量过。
 */
const TONE: Record<BadgeTone, string> = {
  default: "bg-surface-2 text-fg-1",
  accent: "bg-accent-soft text-accent font-semibold",
  ok: "bg-ok-soft text-ok font-semibold",
  warn: "bg-warn-soft text-warn font-semibold",
  danger: "bg-danger-soft text-danger font-semibold",
  free: "bg-free-soft text-free font-semibold",
  muted: "bg-surface-2 text-fg-2",
  outline: "border border-line-strong text-fg-1",
};

export function Badge({
  children,
  tone = "default",
  mono,
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-pill px-1.5 py-px text-2xs leading-4 font-medium whitespace-nowrap",
        mono && "font-mono",
        tone !== "outline" && "border border-transparent",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
