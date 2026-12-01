"use client";

import { useEffect, type RefObject } from "react";

/**
 * 补掉 `<dialog>` 在 Chrome 里的最后一个焦点空洞。
 *
 * 背景：`showModal()` 已经负责焦点陷阱、Esc、关闭回焦、背景 inert —— 这些**不要**手写。
 * 唯一缺的一环是：Tab 走过对话框里最后一个可聚焦元素之后，Chrome 会把焦点交给
 * `document.body`（不是 dialog），下次 Tab 才回到第一个元素。这一步没有任何焦点环，
 * 键盘用户会以为焦点丢了。
 *
 * 这里只做「回绕」一件事：最后一个 → 第一个，第一个 →（Shift+Tab）最后一个。
 * 不接管初始焦点、不接管 Esc、不接管关闭行为。
 */
const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function useDialogFocusLoop(ref: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const items = [...(dialog as HTMLDialogElement).querySelectorAll<HTMLElement>(TABBABLE)].filter(
        (element) => element.offsetParent !== null || element === document.activeElement,
      );
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      // 焦点落在 dialog / body 上时（回绕的中间态），直接送到正确的一端
      if (!(dialog as HTMLDialogElement).contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
        return;
      }

      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first?.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last?.focus();
      }
    }

    dialog.addEventListener("keydown", onKeyDown);
    return () => dialog.removeEventListener("keydown", onKeyDown);
  }, [ref]);
}
