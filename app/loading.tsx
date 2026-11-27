import { TransitionScreen } from "@/components/loading/transition-screen";

/**
 * 根级加载页：只在「整页还没有任何壳」时出现。
 *
 * 典型场景是从站务后台切回主站（或反过来）——两个路由组各有自己的 layout，
 * Next 在目标 layout 就绪前没有顶栏和侧栏可渲染，此时如果只放一个灰色方块，
 * 用户会觉得「页面坏了」。
 *
 * 内容在 components/loading/transition-screen.tsx。抽成组件是为了让这份界面
 * 不依赖路由文件，便于单独调整或临时挂到别处渲染（它本身一闪而过，很难观察）。
 *
 * 壳内导航不会走到这里：(site)/loading.tsx 与 (staff)/loading.tsx 优先级更高，
 * 那两处只替换内容区，壳保持不动。
 */
export default function Loading() {
  return <TransitionScreen />;
}