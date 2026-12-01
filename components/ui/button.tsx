import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "default" | "ghost" | "danger" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

/**
 * 按钮。
 *
 * baseline-ui / 审计修正点：
 *   - 尺寸走 size prop，不再允许从外面打 h-* 覆盖（Tailwind 产物里 h-10 恒胜，
 *     覆盖会静默失效；且 md:h-(--control-h-md) 属于不同断点变体，twMerge 也不会清）
 *   - 危险操作走 variant="danger"，不再靠 className 覆盖 border/text
 *   - 主色 hover 用 --color-accent-hover，不用 brightness()：
 *     brightness 会把 accent-ink（深色字）一起提亮，看起来像发光而不是变色；
 *     而且从 accent 跳到浅青 accent-2 时白字只有 1.79:1
 *   - 焦点环来自 globals.css 的全局 :focus-visible，这里不重复写
 */
const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-sm border " +
  "font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-50";

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "border-accent bg-accent font-semibold text-on-accent " +
    "hover:border-accent-hover hover:bg-accent-hover hover:text-on-accent-hover",
  default:
    "border-line bg-surface-1 text-fg-0 hover:border-line-strong hover:bg-surface-2",
  ghost:
    "border-transparent bg-transparent text-fg-1 hover:bg-surface-2 hover:text-fg-0",
  danger:
    "border-danger/45 bg-danger-soft font-semibold text-danger " +
    "hover:border-danger hover:bg-danger hover:text-on-danger",
  link:
    "border-transparent bg-transparent p-0 font-medium text-accent underline decoration-from-font underline-offset-2 hover:text-accent-hover",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-(--control-h-sm) px-2.5 text-xs",
  md: "h-(--control-h) px-3 text-base md:h-(--control-h-md)",
  lg: "h-(--control-h) px-4 text-base",
  icon: "size-(--control-h) p-0 md:size-(--control-h-md)",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "default",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return <button type={type} className={cn(BASE, VARIANT[variant], SIZE[size], className)} {...props} />;
}

/**
 * 供 <Link> / <a> 复用按钮外观。
 * 不能在 <button> 里套 <a>（无效 HTML，且焦点语义会错）。
 */
export function buttonStyles({
  variant = "default",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(BASE, VARIANT[variant], SIZE[size], className);
}

/**
 * icon-only 按钮。
 * baseline: MUST add aria-label to icon-only buttons —— 这里让 label 成为必填，
 * 漏写在 TS 层就报错，而不是靠 review 发现。
 */
export interface IconButtonProps extends Omit<ButtonProps, "children" | "size"> {
  label: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}

const ICON_SIZE = {
  sm: "size-(--control-h-sm)",
  md: "size-(--control-h) md:size-(--control-h-md)",
  lg: "size-11",
};

export function IconButton({ label, size = "md", className, children, ...props }: IconButtonProps) {
  return (
    <Button
      aria-label={label}
      title={props.title ?? label}
      size="icon"
      className={cn(ICON_SIZE[size], className)}
      {...props}
    >
      {children}
    </Button>
  );
}
