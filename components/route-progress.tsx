"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * 壳内导航进度条。
 *
 * Next App Router 的导航没有可靠的服务端「开始/结束」事件，所以这里用
 * 「路径变化 → 先显示，随后淡出」的近似实现：
 *
 * 1. 首次挂载不显示（避免一进站就闪一下）；
 * 2. pathname 变化时立刻显示，200ms 后进入淡出；
 * 3. 淡出用 CSS 过渡，不阻塞任何渲染。
 *
 * 它只是「正在切换」的视觉提示，不承担数据就绪判断 —— 数据就绪由
 * loading.tsx / Suspense 骨架表达。因此这里故意不接任何业务状态。
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<"idle" | "active" | "fading">("idle");
  const [seenPath, setSeenPath] = useState(pathname);

  useEffect(() => {
    // 首次渲染：只记录基线，不显示进度条。
    if (pathname === seenPath) return;
    setSeenPath(pathname);
    setState("active");
    const timer = window.setTimeout(() => setState("fading"), 220);
    return () => window.clearTimeout(timer);
    // seenPath 只作为基线，不作为触发条件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (state !== "fading") return;
    const timer = window.setTimeout(() => setState("idle"), 260);
    return () => window.clearTimeout(timer);
  }, [state]);

  if (state === "idle") return null;

  return (
    <div
      aria-hidden
      data-state={state}
      className={
        state === "active"
          ? "kp-progress-bar pointer-events-none fixed inset-x-0 top-0 z-[300] opacity-100 transition-opacity duration-150"
          : "kp-progress-bar pointer-events-none fixed inset-x-0 top-0 z-[300] opacity-0 transition-opacity duration-300"
      }
    />
  );
}