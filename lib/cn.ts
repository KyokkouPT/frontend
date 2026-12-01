import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * 唯一允许的 className 合并方式（baseline-ui: MUST use `cn`）。
 *
 * 之前是 `parts.filter(Boolean).join(" ")` —— 看起来能用，实际会让「调用方覆盖
 * variant」**静默失效**：Tailwind 产物里 `.border-line` 排在 `.border-danger`
 * 之后，谁写在前面根本不影响结果。
 *
 * 实测因此失效的三处：
 *   - favorite-button 的「已收藏」态三个覆盖全输，只剩星标填充
 *   - review-queue 的「驳回」和「退回修改」长得一模一样
 *   - class-form / donation-admin / friends-panel 的 h-9 / h-8 高度覆盖无效
 *
 * twMerge 认识同族冲突（bg-* / border-* / text-* / h-* / rounded-* …），
 * 后写的必胜，无关 class 原样保留。
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
