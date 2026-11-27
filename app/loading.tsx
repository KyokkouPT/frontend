import { BrandMark } from "@/components/brand-mark";
import { LoadingAnnouncement } from "@/components/ui/skeleton";

/**
 * 根级加载页：只在「整页还没有任何壳」时出现。
 *
 * 典型场景是从站务后台切回主站（或反过来）——两个路由组各有自己的 layout，
 * Next 在目标 layout 就绪前没有顶栏和侧栏可渲染，此时如果只放一个灰色方块，
 * 用户会觉得「页面坏了」。
 *
 * 所以这里给一个完整的品牌过渡页：品牌标记 + 极光底光 + 一条进度条，
 * 明确表达「正在切换」，而不是看起来像空白错误页。
 *
 * 壳内导航不会走到这里：(site)/loading.tsx 与 (staff)/loading.tsx 优先级更高，
 * 那两处只替换内容区，壳保持不动。
 */
export default function Loading() {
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

        <div className="kp-progress-bar relative mt-1 h-0.5 w-40 overflow-hidden rounded-pill bg-surface-2">
          <span className="sr-only" />
        </div>

        <LoadingAnnouncement label="正在切换页面" />
      </div>
    </main>
  );
}