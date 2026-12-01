import React, {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";

/**
 * 表单控件。
 *
 * baseline-ui / 审计修正点：
 *   - 错误必须显示在「动作发生的地方」：Field 自带 error 槽位 +
 *     aria-describedby + role="alert"，不再由调用方把错误抛到 Panel 顶部
 *   - 焦点环来自 globals.css 的全局 :focus-visible，这里不写 focus:outline-none
 *     （那会取消焦点环却没有补偿，键盘用户看不到焦点）
 *   - 高度走 --control-h token，不再写死两套高度
 *   - 不再使用任意像素字号（text-[11.5px] 会绕过 @theme 且丢失行高）
 */
const CONTROL =
  "w-full rounded-sm border border-line bg-surface-0 text-fg-0 placeholder:text-fg-2 " +
  "transition-[border-color] duration-150 ease-out hover:border-line-strong " +
  "focus:border-accent disabled:cursor-not-allowed disabled:opacity-50 " +
  "aria-invalid:border-danger aria-invalid:focus:border-danger";

const CONTROL_H = "h-(--control-h) px-3 text-sm md:h-(--control-h-md)";

export function Field({
  label,
  hint,
  htmlFor,
  required,
  error,
  children,
  className,
  as = "field",
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  required?: boolean;
  /** 错误信息：渲染在控件正下方，并被 aria-describedby 关联 */
  error?: string | null;
  children: ReactNode;
  className?: string;
  /** "group"：没有单一控件目标（如一组 checkbox），label 改为 legend 语义 */
  as?: "field" | "group";
}) {
  /**
   * aria-describedby 与 aria-invalid 必须落在**控件本身**，不是外层 div ——
   * 否则读屏软件根本不会把错误读给用户（DOM 上 div 与控件没有关联）。
   * 用 cloneElement 注入，调用方不必在每个 Input 上手写一遍，也就不会漏。
   */
  const control = withAria(children, {
    "aria-describedby":
      error && htmlFor ? `${htmlFor}-error` : hint && htmlFor ? `${htmlFor}-hint` : undefined,
    "aria-invalid": error ? true : undefined,
  });

  const body = (
    <>
      {control}
      {error ? (
        <p
          id={htmlFor ? `${htmlFor}-error` : undefined}
          role="alert"
          className="text-pretty text-xs leading-4 font-medium text-danger"
        >
          {error}
        </p>
      ) : (
        hint && (
          <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="text-pretty text-xs leading-4 text-fg-2">
            {hint}
          </p>
        )
      )}
    </>
  );

  if (as === "group") {
    return (
      <fieldset className={cn("grid content-start gap-1.5", className)}>
        <legend className="flex items-center gap-1 text-xs leading-4 font-medium text-fg-1">
          {label}
          {required && <span className="text-danger">*</span>}
        </legend>
        {body}
      </fieldset>
    );
  }

  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-center gap-1 text-xs leading-4 font-medium text-fg-1">
        {label}
        {required && <span className="text-danger">*</span>}
      </label>
      {body}
    </div>
  );
}

/**
 * 文本输入。
 *
 * 用 forwardRef：上传页需要在「转种载入文件」时直接写 `input.files`，
 * 否则原生控件上仍显示"未选择文件"。
 */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(CONTROL, CONTROL_H, className)} {...props} />;
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(CONTROL, "min-h-22 resize-y px-3 py-2 text-sm leading-relaxed", className)}
        {...props}
      />
    );
  },
);

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <select className={cn(CONTROL, CONTROL_H, "cursor-pointer", className)} {...props}>
      {children}
    </select>
  );
}

/**
 * 开关：原生 checkbox + accent-color。
 *
 * baseline 禁止手搓键盘/焦点行为；原生 checkbox 天生可 Tab、空格切换、读屏正确。
 * 用 peer + ::after 做出「轨道 + 圆点」外观，不引入第三方原语。
 */
export function Toggle({
  id,
  label,
  hint,
  error,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-start gap-2.5">
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            "peer relative mt-0.5 h-5 w-9 shrink-0 appearance-none rounded-pill border border-line-strong bg-surface-3",
            "transition-[background-color,border-color] duration-150 ease-out",
            "checked:border-accent checked:bg-accent",
            "disabled:cursor-not-allowed disabled:opacity-50",
            // 圆点：用 ::after，只动 transform
            "after:block after:size-3.5 after:translate-x-0.5 after:rounded-pill after:bg-fg-2",
            "after:transition-transform after:duration-150 after:ease-out after:content-['']",
            "checked:after:translate-x-4.5 checked:after:bg-on-accent",
          )}
          {...props}
        />
        <label htmlFor={id} className="grid gap-0.5">
          <span className="text-sm leading-5 font-medium text-fg-0">{label}</span>
          {hint && !error && (
            <span id={`${id}-hint`} className="text-pretty text-xs leading-4 text-fg-2">
              {hint}
            </span>
          )}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-pretty text-xs leading-4 font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** 只读的键值信息块，用于详情/确认页 */
export function DescriptionList({
  items,
  columns = 1,
  className,
}: {
  items: [ReactNode, ReactNode][];
  columns?: 1 | 2;
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-0", columns === 2 ? "sm:grid-cols-2" : "grid-cols-1", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="flex items-baseline gap-3 border-b border-line/60 py-2 last:border-0">
          <dt className="w-24 shrink-0 text-xs text-fg-2">{k}</dt>
          <dd className="min-w-0 text-sm">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * 把 aria-* 注入到唯一的子控件上。
 * 只有单个 React 元素子节点时才有意义；其它情况原样返回，调用方自己负责关联。
 * 调用方显式写了的 aria 属性优先，不被覆盖。
 */
function withAria(
  children: ReactNode,
  attrs: { "aria-describedby"?: string; "aria-invalid"?: true },
): ReactNode {
  if (!React.isValidElement(children)) return children;
  if (!attrs["aria-describedby"] && !attrs["aria-invalid"]) return children;
  const props = children.props as Record<string, unknown>;
  return React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
    ...("aria-describedby" in props || !attrs["aria-describedby"]
      ? {}
      : { "aria-describedby": attrs["aria-describedby"] }),
    ...("aria-invalid" in props || !attrs["aria-invalid"] ? {} : { "aria-invalid": attrs["aria-invalid"] }),
  });
}
