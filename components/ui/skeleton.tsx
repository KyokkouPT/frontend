import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * 加载骨架基元。
 *
 * 只在 loading.tsx / Suspense 占位里用；不要在正常渲染路径里拿它当「空数据」
 * —— 那会让用户误以为一直在加载。
 *
 * 尺寸一律用 className 指定（h-*、w-*），这里只管「骨架」的观感，
 * 避免每个调用方重复写 animate-pulse / bg-surface-2。
 */

/** 单块骨架。宽度不传时按父容器撑满。 */
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return <div aria-hidden className={cn("kp-skeleton", "h-3", className)} style={style} />;
}

/** 一行文本骨架，按行宽比例排布，用于段落占位。 */
export function SkeletonText({
  lines = 2,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("grid gap-2", className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className="h-3 rounded-xs"
          // 逐行递减宽度，比等宽更像真实段落
          style={{ width: `${String(100 - index * 14)}%` }}
        />
      ))}
    </div>
  );
}

/** 页头骨架：与 PageHeader 的标题 + 计数 + 描述结构对齐，避免切换时跳动。 */
export function SkeletonPageHeader({ withActions = false }: { withActions?: boolean }) {
  return (
    <div className="mt-3 mb-6 border-b border-line">
      <div className="flex flex-wrap items-end gap-4 pb-4">
        <div className="grid gap-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-3 w-64" />
        </div>
        {withActions && (
          <div className="ml-auto flex gap-2">
            <Skeleton className="h-(--control-h-md) w-24" />
            <Skeleton className="h-(--control-h-md) w-20" />
          </div>
        )}
      </div>
    </div>
  );
}

/** 卡片骨架：标题栏 + 内容，与 Panel 的圆角/描边一致。 */
export function SkeletonPanel({
  className,
  bodyClassName,
  rows = 3,
  title = true,
  children,
}: {
  className?: string;
  bodyClassName?: string;
  rows?: number;
  title?: boolean;
  /** 传了就用自己的结构替代默认的 rows 行骨架（表格等特殊布局）。 */
  children?: ReactNode;
}) {
  return (
    <section
      aria-hidden
      className={cn("min-w-0 overflow-hidden rounded-md border border-line bg-surface-1", className)}
    >
      {title && (
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Skeleton className="h-4 w-24" />
        </div>
      )}
      {children ?? (
        <div className={cn("grid gap-2.5 p-4", bodyClassName)}>
          {Array.from({ length: rows }, (_, index) => (
            <Skeleton key={index} className="h-4" />
          ))}
        </div>
      )}
    </section>
  );
}

/** 列表行骨架：用于种子行、用户行这类「图标 + 两行文字 + 右侧数字」的结构。 */
export function SkeletonRow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex items-center gap-3 rounded-md border border-line bg-surface-1 px-4 py-3",
        className,
      )}
    >
      <Skeleton className="size-9 shrink-0 rounded-sm" />
      <div className="grid min-w-0 flex-1 gap-2">
        <Skeleton className="h-3.5 w-[62%]" />
        <Skeleton className="h-3 w-[38%]" />
      </div>
      <Skeleton className="hidden h-3 w-16 shrink-0 sm:block" />
    </div>
  );
}

/** 统计卡骨架，与 StatCard 的尺寸对齐。 */
export function SkeletonStat({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("grid content-start gap-2 rounded-md border border-line bg-surface-1 p-4", className)}
    >
      <Skeleton className="h-2.5 w-16" />
      <Skeleton className="h-6 w-20" />
    </div>
  );
}

/**
 * 「正在加载」的无障碍播报。
 *
 * 视觉骨架对读屏软件没有意义，所以单独给一句 role="status" 文本；
 * 同时把视觉骨架标记 aria-hidden，避免读屏念一堆空 div。
 */
export function LoadingAnnouncement({ label = "正在加载" }: { label?: string }) {
  return (
    <p role="status" aria-live="polite" className="sr-only">
      {label}…
    </p>
  );
}

/** 内容区骨架的通用容器：统一内边距与最大宽度，与两个壳的内容区一致。 */
export function SkeletonSurface({
  children,
  className,
  maxWidth = "1440px",
}: {
  children: ReactNode;
  className?: string;
  maxWidth?: "1440px" | "1200px";
}) {
  return (
    <div
      className={cn("mx-auto w-full flex-1 p-3 md:p-6", className)}
      style={{ maxWidth }}
      aria-busy="true"
    >
      {children}
    </div>
  );
}