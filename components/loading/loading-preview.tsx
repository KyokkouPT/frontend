import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

/**
 * 预览页的入口卡片。
 *
 * 服务端组件即可（不需要交互），但保留独立组件是为了让预览页结构更清楚：
 * 以后加新的加载态，只改 items 数组。
 */
export function LoadingPreview({
  items,
}: {
  items: { key: string; title: string; description: string; href: string }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className="group grid content-start gap-1.5 rounded-md border border-line bg-surface-1 p-4 transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          <span className="flex items-center gap-1.5 text-sm font-semibold text-fg-0">
            {item.title}
            <ArrowUpRight className="size-3.5 text-fg-2 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
          <span className="text-xs leading-relaxed text-fg-1">{item.description}</span>
        </Link>
      ))}
    </div>
  );
}