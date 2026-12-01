import { LoadingAnnouncement, Skeleton, SkeletonPanel, SkeletonStat } from "@/components/ui/skeleton";

/**
 * 站务壳内加载态的内容区（不含站务顶栏与左侧导航）。
 *
 * 站务页以「页头 + 统计 + 表格」为主，所以骨架按表格行铺，
 * 比通用行骨架更贴近真实结构，加载完成时的位移最小。
 */
export function StaffLoadingBody() {
  return (
    <div aria-busy="true">
      <LoadingAnnouncement label="正在加载站务页面" />

      <div className="mt-3 mb-6 border-b border-line">
        <div className="flex flex-wrap items-end gap-4 pb-4">
          <div className="grid gap-2">
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3 w-52" />
          </div>
          <div className="ml-auto flex gap-2">
            <Skeleton className="h-(--control-h-md) w-24" />
            <Skeleton className="h-(--control-h-md) w-20" />
          </div>
        </div>
      </div>

      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <SkeletonStat key={index} />
          ))}
        </div>

        <SkeletonPanel rows={0} bodyClassName="gap-0 p-0">
          <div aria-hidden className="divide-y divide-line">
            <div className="flex items-center gap-3 bg-surface-2/60 px-4 py-2.5">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="ml-auto h-2.5 w-20" />
            </div>
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="h-3.5 w-[28%]" />
                <Skeleton className="h-3 w-[16%]" />
                <Skeleton className="hidden h-3 w-[12%] sm:block" />
                <Skeleton className="ml-auto h-6 w-16 rounded-pill" />
              </div>
            ))}
          </div>
        </SkeletonPanel>
      </div>
    </div>
  );
}