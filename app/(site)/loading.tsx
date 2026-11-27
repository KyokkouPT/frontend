import { SiteLoadingBody } from "@/components/loading/site-loading-body";

/**
 * 站点壳内加载态：只替换右侧内容区，顶栏/侧栏/页脚保持不动。
 *
 * 这样站内跳转时界面不闪、不跳，侧栏滚动位置也不丢。
 * 结构对齐最常见的页面（页头 + 统计卡 + 列表），避免加载完成时大幅位移。
 */
export default function SiteLoading() {
  return <SiteLoadingBody />;
}
