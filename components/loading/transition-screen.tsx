import { LoadingAnnouncement } from "@/components/ui/skeleton";

/**
 * 跨壳过渡页（根级 loading 的内容）。
 *
 * 只放两样东西：一条加载条 + 一句提示文字。这里是「整页还没有壳」的瞬间，
 * 多放品牌、标题、装饰反而会在壳就绪后产生一次明显的视觉跳变，
 * 越素净越不容易被注意到。
 *
 * 单独抽成组件的原因：`app/loading.tsx` 只在整页还没有壳时出现，
 * 本地速度快时几乎看不到，无法单独验收外观。抽出来之后
 * `/dev/loading?view=transition` 预览页与真实 loading 渲染的是同一份代码。
 */
export function TransitionScreen() {
  return (
    <main
      id="main"
      aria-busy="true"
      className="grid min-h-dvh place-items-center p-6"
    >
      <div className="grid w-full max-w-[220px] justify-items-center gap-3">
        <p className="text-sm text-fg-1">正在切换页面…</p>
        <div className="kp-progress-bar relative h-0.5 w-full overflow-hidden rounded-pill bg-surface-2" />
        <LoadingAnnouncement label="正在切换页面" />
      </div>
    </main>
  );
}