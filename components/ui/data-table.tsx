import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** 数据表。宽表自动横向滚动，不会把页面撑破。 */
export function DataTable({
  children,
  className,
  minWidth,
  caption,
}: {
  children: ReactNode;
  className?: string;
  minWidth?: string;
  /** 表格标题：读屏可感知，视觉隐藏 */
  caption?: string;
}) {
  return (
    <div className={cn("min-w-0 max-w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-sm" style={minWidth ? { minWidth } : undefined}>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="text-xs text-fg-2">
      <tr className="border-b border-line">{children}</tr>
    </thead>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function TR({
  children,
  className,
  hover = true,
}: {
  children: ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <tr
      className={cn(
        "border-b border-line last:border-0",
        hover && "transition-colors hover:bg-surface-2",
        className,
      )}
    >
      {children}
    </tr>
  );
}

export function TH({
  children,
  className,
  numeric,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { children?: ReactNode; numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 font-semibold whitespace-nowrap",
        numeric ? "text-right" : "text-left",
        className,
      )}
      {...props}
    >
      {children}
    </th>
  );
}

export function TD({
  children,
  className,
  numeric,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { children?: ReactNode; numeric?: boolean }) {
  return (
    <td
      className={cn(
        "px-4 py-2.5 align-middle",
        numeric && "text-right font-mono tabular-nums",
        className,
      )}
      {...props}
    >
      {children}
    </td>
  );
}
