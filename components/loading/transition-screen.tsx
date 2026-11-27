import { BrandMark } from "@/components/brand-mark";
import { LoadingAnnouncement } from "@/components/ui/skeleton";

/**
 * 跨壳过渡页（根级 loading 的内容）。
 *
 * 单独抽成组件的原因：`app/loading.tsx` 只在整页还没有壳时出现，
 * 本地速度快时几乎看不到，无法单独验收外观。抽出来之后
 * `/dev/loading` 预览页与真实 loading 渲染的是同一份代码，不会走样。
 */
export function TransitionScreen() {
  return (
    <main
      id="main"
      className="relative grid min-h-dvh place-items-center overflow-hidden p-6"
      aria-busy="true"
    >
      {/* 极光底光：与 body 的两团光同色系，让过渡页不像「另一个网站」 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "radial-gradient(520px 320px at 50% 22%, var(--glow-a), transparent 70%), radial-gradient(420px 260px at 68% 78%, var(--glow-b), transparent 72%)",
        }}
      />

      <div className="relative grid w-full max-w-sm justify-items-center gap-5 text-center">
        <div className="relative grid place-items-center">
          {/* 品牌标记外围的呼吸圈 */}
          <span
            aria-hidden
            className="kp-skeleton-solid absolute size-16 rounded-pill ring-1 ring-line"
          />
          <BrandMark size={34} />
        </div>

        <div className="grid w-full gap-2.5">
          <p className="text-lg font-semibold tracking-[-0.01em] text-fg-0">KyokkouPT</p>
          <p className="text-sm text-fg-1">正在切换页面…</p>
        </div>

        <div className="kp-progress-bar relative mt-1 h-0.5 w-40 overflow-hidden rounded-pill bg-surface-2" />

        <LoadingAnnouncement label="正在切换页面" />
      </div>
    </main>
  );
}