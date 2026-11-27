import {
  LoadingAnnouncement,
  Skeleton,
  SkeletonPanel,
  SkeletonRow,
  SkeletonStat,
} from "@/components/ui/skeleton";

/**
 * 站点壳内加载态的内容区（不含顶栏/侧栏，那两个由 AppShell 保持不动）。
 *
 * 抽成组件以便 `/dev/loading` 预览页复用同一份代码。
 */
export function SiteLoadingBody() {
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