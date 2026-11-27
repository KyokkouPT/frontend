import {
  LoadingAnnouncement,
  Skeleton,
  SkeletonPanel,
  SkeletonRow,
  SkeletonStat,
} from "@/components/ui/skeleton";

/**
 * 站点壳内加载态：只替换右侧内容区，顶栏/侧栏/页脚保持不动。
 *
 * 这样站内跳转时界面不闪、不跳，侧栏滚动位置也不丢。
 * 结构对齐最常见的页面（页头 + 统计卡 + 列表），避免加载完成时大幅位移。
 */
export default function SiteLoading() {
  return (
    <div aria-busy="true">
      <LoadingAnnouncement />

      {/* 页头 */}
      <div className="mt-3 mb-6 border-b border-line">
        <div className="flex flex-wrap items-end gap-4 pb-4">
          <div className="grid gap-2">
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
      </div>

      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <SkeletonStat key={index} />
          ))}
        </div>

        <div className="grid gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <SkeletonRow key={index} />
          ))}
        </div>

        <SkeletonPanel rows={2} />
      </div>
    </div>
  );
}