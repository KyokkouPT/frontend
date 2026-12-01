"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import type { NavItem } from "@kyokkou/contracts";
import { isNavItemActive } from "@/lib/nav";
import { navIcon } from "@/lib/nav-icons";
import { getNavOpen, setNavOpen, subscribeNav } from "@/lib/nav-store";
import { useDialogFocusLoop } from "@/lib/use-dialog-focus-loop";
import { cn } from "@/lib/cn";
import { useBootstrap } from "./providers/bootstrap-provider";
import { ThemeSwitch } from "./theme-switch";

/**
 * 移动端导航抽屉：< md 时侧栏隐藏，改为汉堡 + 抽屉。
 *
 * 用原生 <dialog>.showModal()，而不是手写 fixed 浮层 + document keydown：
 *   - 焦点陷阱 / Esc / 回焦 / 背景 inert 全部由浏览器负责
 *   - 背景内容不可 Tab、不可点击（手写版做不到，键盘能一路跑到页脚）
 *   - 顶层渲染，不受顶栏 backdrop-filter 的层叠上下文影响，
 *     因此不再需要 createPortal，也不再任意指定层级
 *
 * 入场动画仍由 CSS @starting-style 负责，不依赖 rAF。
 */
const EXIT_MS = 200;

export function MobileNav() {
  const bootstrap = useBootstrap();
  const open = useSyncExternalStore(subscribeNav, getNavOpen, () => false);
  const [isClient, setIsClient] = useState(false);
  const [present, setPresent] = useState(false);
  const pathname = usePathname() ?? "/";
  const siteGroups = bootstrap?.nav.site ?? [];
  const siteName = bootstrap?.site.name ?? "KyokkouPT";

  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogFocusLoop(dialogRef);

  useEffect(() => setIsClient(true), []);

  // 路由变化自动收起
  useEffect(() => setNavOpen(false), [pathname]);

  // present 决定是否留在 DOM 里（关闭动画播完才卸载）
  useEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    const timer = setTimeout(() => setPresent(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);

  // 原生 dialog 的开关由 showModal/close 驱动
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open, present]);

  // 浏览器原生 close（Esc）同步回 store
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onNativeClose = () => setNavOpen(false);
    dialog.addEventListener("close", onNativeClose);
    return () => dialog.removeEventListener("close", onNativeClose);
  }, [present]);

  const close = useCallback(() => setNavOpen(false), []);

  function linkClass(item: NavItem) {
    const active = isNavItemActive(item, pathname);
    return cn(
      "flex h-11 items-center gap-3 rounded-sm px-3 text-sm transition-colors duration-150 ease-out",
      active
        ? "bg-accent-soft font-semibold text-accent"
        : "font-medium text-fg-1 hover:bg-surface-2 hover:text-fg-0",
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setNavOpen(true)}
        aria-label="打开导航"
        aria-expanded={open}
        className="grid size-(--control-h) shrink-0 place-items-center rounded-sm text-fg-1 transition-colors duration-150 ease-out hover:bg-surface-2 hover:text-fg-0 md:hidden"
      >
        <Menu aria-hidden className="size-5" />
      </button>

      {isClient && present && (
        <dialog
          ref={dialogRef}
          className="kp-dialog kp-dialog-drawer md:hidden"
          aria-label={`${siteName} 导航`}
          onClick={(event) => {
            if (event.target === dialogRef.current) close();
          }}
        >
          <nav aria-label="站点导航" className="flex h-dvh w-80 max-w-[86vw] flex-col overflow-y-auto overscroll-contain bg-surface-0">
            <div className="flex items-center gap-2 border-b border-line px-3 py-3">
              <span className="truncate text-md font-semibold">{siteName}</span>
              <button
                type="button"
                onClick={close}
                aria-label="关闭导航"
                className="ml-auto grid size-8 place-items-center rounded-sm text-fg-2 transition-colors duration-150 ease-out hover:bg-surface-2 hover:text-fg-0"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>

            <div className="grid gap-4 px-2 py-2">
              {siteGroups.map((group, groupIndex) => (
                <div key={group.label ?? `group-${String(groupIndex)}`} className="grid gap-0.5">
                  {group.label && <p className="px-3 pb-1 text-2xs font-semibold text-fg-2">{group.label}</p>}
                  <ul className="grid gap-0.5">
                    {group.items.map((item) => {
                      const Icon = navIcon(item.icon);
                      return (
                        <li key={item.key}>
                          <Link href={item.href} className={linkClass(item)} onClick={close}>
                            <Icon aria-hidden className="size-4 shrink-0 opacity-85" />
                            {item.label}
                            {item.badge && (
                              <span className="ml-auto rounded-xs bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-fg-2">
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}

              {siteGroups.length === 0 && (
                <p className="px-3 py-2 text-pretty text-sm text-fg-2">
                  导航暂不可用，请确认后端已启动后刷新页面。
                </p>
              )}
            </div>

            <div className="mt-auto grid gap-3 border-t border-line p-3">
              <div className="flex items-center justify-between text-sm text-fg-1">
                <span>主题</span>
                <ThemeSwitch />
              </div>
              {bootstrap?.me ? (
                <div className="flex items-center justify-between text-sm text-fg-1">
                  <span className="truncate">已登录：{bootstrap.me.username}</span>
                  <Link href="/me" onClick={close} className="text-accent hover:underline">
                    我的
                  </Link>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={close}
                  className="flex h-(--control-h) items-center justify-center rounded-sm border border-line bg-surface-1 text-sm text-fg-1 transition-colors duration-150 ease-out hover:border-line-strong hover:text-fg-0"
                >
                  登录
                </Link>
              )}
            </div>
          </nav>
        </dialog>
      )}
    </>
  );
}
