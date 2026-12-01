"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { Field, Textarea } from "./field";
import { useDialogFocusLoop } from "@/lib/use-dialog-focus-loop";

/**
 * 破坏性操作确认框。
 *
 * baseline: MUST use an AlertDialog for destructive or irreversible actions.
 *
 * 用原生 <dialog> + showModal() 而不是第三方原语：
 *   - 焦点陷阱、Esc 关闭、关闭后回焦触发元素：浏览器负责
 *   - 背景 inert：浏览器负责
 *   - 顶层渲染、z-index 不受祖先 backdrop-filter 影响：浏览器负责
 *
 * 唯一需要手写的是一处浏览器没覆盖的空洞：Tab 走过最后一个可聚焦元素后，
 * Chrome 会把焦点交给 document.body（不是 dialog），下一轮 Tab 才回到首个元素。
 * 那一步没有任何焦点环，键盘用户会以为焦点丢了。见 use-dialog-focus-loop.ts。
 *
 * 替换 window.confirm / window.prompt：需要理由的删除用 requireReason，
 * 理由校验错误就地显示，不再弹第二个 prompt。
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "确认",
  cancelLabel = "取消",
  tone = "danger",
  requireReason,
  pending = false,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: 删除/封禁/销毁；warn: 会改变状态但可逆 */
  tone?: "danger" | "warn";
  /** 需要填写理由（会写进审计日志） */
  requireReason?: { label: string; hint?: string; minLength?: number };
  pending?: boolean;
  /** 来自后端的提交错误：就地显示在按钮上方 */
  error?: string | null;
  onConfirm: (reason: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogFocusLoop(dialogRef);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descId = `${baseId}-desc`;
  const reasonId = `${baseId}-reason`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setReason("");
      setReasonError(null);
      dialog.showModal();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // 原生 close 事件（Esc / 表单 method=dialog）同步回父级状态
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    function onClose() {
      onOpenChange(false);
    }
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, [onOpenChange]);

  function submit() {
    const min = requireReason?.minLength ?? 2;
    if (requireReason && reason.trim().length < min) {
      setReasonError(`至少 ${String(min)} 个字`);
      return;
    }
    setReasonError(null);
    onConfirm(reason.trim());
  }

  return (
    <dialog
      ref={dialogRef}
      className="kp-dialog"
      // 破坏性操作用 alertdialog：读屏会立即播报标题与描述，不等用户导航过去
      role={tone === "danger" ? "alertdialog" : "dialog"}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(event) => {
        if (event.target === dialogRef.current && !pending) onOpenChange(false);
      }}
      onCancel={(event) => {
        // 提交中不允许 Esc 关闭，避免"点了确认但被 Esc 打断"的中间态
        if (pending) event.preventDefault();
      }}
    >
      <div className="grid gap-4 p-5">
        <div className="grid gap-1.5">
          <h2 id={titleId} className="text-balance text-md font-semibold">
            {title}
          </h2>
          {description && (
            <p id={descId} className="text-pretty text-sm leading-5 text-fg-1">
              {description}
            </p>
          )}
        </div>

        {requireReason && (
          <Field
            label={requireReason.label}
            htmlFor={reasonId}
            required
            error={reasonError}
            hint={requireReason.hint}
          >
            <Textarea
              id={reasonId}
              value={reason}
              minLength={requireReason.minLength ?? 2}
              maxLength={500}
              rows={3}
              disabled={pending}
              onChange={(event) => {
                setReason(event.target.value);
                if (reasonError) setReasonError(null);
              }}
            />
          </Field>
        )}

        {error && (
          <p role="alert" className="rounded-sm border border-danger/45 bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="default" disabled={pending} onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            disabled={pending}
            aria-busy={pending}
            onClick={submit}
            className={cn(pending && "cursor-progress")}
          >
            {pending ? "处理中…" : confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
