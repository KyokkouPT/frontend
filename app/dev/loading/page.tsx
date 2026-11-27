import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { DEV_TOOLS_ENABLED } from "@/lib/dev-only";
import { TransitionScreen } from "@/components/loading/transition-screen";
import { SiteLoadingBody } from "@/components/loading/site-loading-body";
import { StaffLoadingBody } from "@/components/loading/staff-loading-body";
import { LoadingPreview } from "@/components/loading/loading-preview";

export const metadata: Metadata = { title: "加载状态预览" };

/**
 * 加载状态预览（仅开发环境）。
 *
 * 三种加载态平时都是一闪而过，本地几乎看不到，所以这里把它们单独渲染出来：
 *
 * - `?view=transition` 跨壳过渡页（整页，无壳）
 * - `?view=site`       站点壳内骨架（含真实顶栏/侧栏）
 * - `?view=staff`      站务壳内骨架（含真实站务顶栏/导航）
 * - 不传 `view`        一页三栏总览
 *
 * 生产构建下直接 404，不会暴露给访客（开关见 lib/dev-only.ts：
 * 构建期静态内联，不依赖运行时 NODE_ENV）。
 *
 * 注意：`view=site|staff` 用的是**真实的壳**，所以需要能读到 bootstrap；
 * 未登录时站点壳仍可渲染（游客可浏览），站务壳的导航可能为空。
 */
export default async function LoadingPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // 必须在任何 await 之前判定：一旦开始流式渲染，notFound() 就改不了状态码，
  // 生产环境会变成「200 + 404 页面」而不是真正的 404。
  if (!DEV_TOOLS_ENABLED) notFound();

  const params = await searchParams;
  const view = typeof params.view === "string" ? params.view : "";

  if (view === "transition") {
    return <TransitionScreen />;
  }

  // 站点壳内骨架：套上真实 AppShell，只把内容区换成骨架
  if (view === "site") {
    const { AppShell } = await import("@/components/app-shell");
    return (
      <AppShell>
        <LoadingPreviewBar label="站点壳内加载态" />
        <SiteLoadingBody />
      </AppShell>
    );
  }

  // 站务壳内骨架：套上真实 StaffShell
  if (view === "staff") {
    const { StaffShell } = await import("@/components/staff-shell");
    return (
      <StaffShell>
        <LoadingPreviewBar label="站务壳内加载态" />
        <StaffLoadingBody />
      </StaffShell>
    );
  }

  return (
    <main id="main" className="mx-auto grid w-full max-w-5xl gap-6 p-4 md:p-8">
      <header className="grid gap-1.5">
        <p className="font-mono text-2xs tracking-[0.08em] text-accent uppercase">dev only</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">加载状态预览</h1>
        <p className="text-sm text-fg-1">
          这些界面平时一闪而过，这里可以单独看。生产构建下本页返回 404。
        </p>
      </header>

      <LoadingPreview
        items={[
          {
            key: "transition",
            title: "跨壳过渡页",
            description: "站务 ⇄ 主站切换时出现，只有加载条与提示文字。对应 app/loading.tsx。",
            href: "/dev/loading?view=transition",
          },
          {
            key: "site",
            title: "站点壳内骨架",
            description: "站内跳转时只替换内容区。对应 app/(site)/loading.tsx。",
            href: "/dev/loading?view=site",
          },
          {
            key: "staff",
            title: "站务壳内骨架",
            description: "站务跳转时只替换内容区。对应 app/(staff)/loading.tsx。",
            href: "/dev/loading?view=staff",
          },
        ]}
      />

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">缩略预览</h2>
        <p className="text-sm text-fg-1">
          下面三块用 iframe 同时加载，方便对比观感；点标题可在整页里看细节。
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          {[
            { key: "transition", title: "跨壳过渡页", height: 380 },
            { key: "site", title: "站点壳内骨架", height: 380 },
            { key: "staff", title: "站务壳内骨架", height: 380 },
          ].map((frame) => (
            <div key={frame.key} className="grid gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-medium">{frame.title}</h3>
                <Link
                  href={`/dev/loading?view=${frame.key}`}
                  className="text-2xs text-accent hover:underline"
                >
                  整页打开 ↗
                </Link>
              </div>
              <iframe
                title={frame.title}
                src={`/dev/loading?view=${frame.key}`}
                className="w-full rounded-md border border-line bg-surface-0"
                style={{ height: frame.height }}
                loading="lazy"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-2 rounded-md border border-line bg-surface-1 p-4">
        <h2 className="text-sm font-semibold">真实触发方式</h2>
        <ul className="grid gap-1.5 text-sm text-fg-1">
          <li>
            · 过渡页：在 <code className="rounded-sm bg-surface-2 px-1">/staff/review</code>{" "}
            点「← 返回站点」，或从主站进入站务后台。
          </li>
          <li>
            · 壳内骨架：浏览器开发者工具 → Network 限速（Slow 3G），再在站内点击导航。
          </li>
          <li>· 想看得更久：DevTools → Performance 面板无影响，限速是最可靠的办法。</li>
        </ul>
      </section>
    </main>
  );
}

/** 预览页在真实壳里加的一条提示条，避免和真实加载态混淆。 */
function LoadingPreviewBar({ label }: { label: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-sm border border-dashed border-line-strong bg-surface-2/60 px-3 py-2 text-2xs text-fg-1">
      <span className="font-mono tracking-[0.06em] text-accent uppercase">dev preview</span>
      <span>{label}</span>
      <Link href="/dev/loading" className="ml-auto text-accent hover:underline">
        返回总览
      </Link>
    </div>
  );
}