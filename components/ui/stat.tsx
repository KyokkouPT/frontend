import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

const TONE = {
  default: "text-fg-0",
  accent: "text-accent",
  ok: "text-ok",
  warn: "text-warn",
  danger: "text-danger",
} as const;

export function StatCard({
  label,
  value,
  sub,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: keyof typeof TONE;
  icon?: ReactNode;
}) {
  return (
    <div className="grid content-start gap-1 rounded-md border border-line bg-surface-1 p-4">
      <div className="flex items-center gap-1.5 text-xs text-fg-2">
        {icon}
        <span className="text-balance">{label}</span>
      </div>
      <div className={cn("font-mono text-xl leading-none font-semibold tabular-nums", TONE[tone])}>
        {value}
      </div>
      {sub && <div className="text-pretty text-xs text-fg-2">{sub}</div>}
    </div>
  );
}

/** 键值行：左标签右数值，数值等宽右对齐 */
export function StatRow({
  k,
  v,
  tone,
  mono = true,
}: {
  k: ReactNode;
  v: ReactNode;
  tone?: keyof typeof TONE;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="min-w-0 truncate text-fg-2">{k}</span>
      <span
        className={cn(
          "ml-auto shrink-0 font-medium tabular-nums",
          mono && "font-mono",
          tone ? TONE[tone] : "",
        )}
      >
        {v}
      </span>
    </div>
  );
}

export function Bar({
  value,
  tone = "accent",
  height = 6,
  label,
}: {
  /** 0-100 */
  value: number;
  tone?: "accent" | "ok" | "warn" | "danger";
  height?: number;
  label?: ReactNode;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  // §6：不再用 accent → accent-2 的双色渐变装饰；条形填充用实心 accent。
  // 若需要色调区分，走 tone；渐变只保留给品牌标记与分享率环。
  const fill: CSSProperties =
    tone === "accent"
      ? { backgroundColor: "var(--color-accent)" }
      : { backgroundColor: `var(--color-${tone})` };

  return (
    <div className="grid gap-1.5">
      {label && <div className="flex justify-between text-xs text-fg-2">{label}</div>}
      <div
        className="overflow-hidden rounded-sm bg-surface-3"
        style={{ height }}
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={typeof label === "string" ? label : undefined}
      >
        {/*
          宽度即时生效，视觉用 transform: scaleX() —— transition-[width] 会动布局属性，
          页面里多个进度条一起动时每帧触发布局。scaleX 只走合成器。
        */}
        <i
          className="block h-full origin-left rounded-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ width: "100%", transform: `scaleX(${clamped / 100})`, ...fill }}
        />
      </div>
    </div>
  );
}
