import { StaffLoadingBody } from "@/components/loading/staff-loading-body";

/**
 * 站务壳内加载态：只替换右侧内容区，站务顶栏与左侧导航保持不动。
 *
 * 骨架按「页头 + 统计 + 表格」铺，贴近站务页的真实结构。
 */
export default function StaffLoading() {
  return <StaffLoadingBody />;
}
