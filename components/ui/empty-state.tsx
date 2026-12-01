import type { ReactNode } from "react";

/**
 * 空态。
 *
 * baseline: MUST give empty states one clear next action.
 *
 * `actions` 目前是 optional，因为已有 26 处调用点里有一部分确实没有可做的事
 * （例如「队列已清空」）。完全强制必填会一次性否掉全部调用点，且需要给每个
 * 场景想一个假动作——那是更糟的结果。
 *
 * 折中：类型上保留 optional，但**在开发期用 console.warn 提示**，
 * 让缺出口的空态在控制台暴露出来，而不是静默通过。带 actions 的空态零噪音。
 */
export function EmptyState({
  icon,
  title,
  description,
  actions,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  /** 一条明确的下一步。缺失时会在开发环境给出告警。 */
  actions?: ReactNode;
}) {
  if (process.env.NODE_ENV !== "production" && !actions) {
    // 只在服务端/客户端各报一次，避免刷屏；定位靠 title
    const key = `kp-empty-state:${title}`;
    const store = globalThis as unknown as { __kpEmptyWarned?: Set<string> };
    store.__kpEmptyWarned ??= new Set();
    if (!store.__kpEmptyWarned.has(key)) {
      store.__kpEmptyWarned.add(key);
      console.warn(
        `[EmptyState] 「${title}」没有 actions。` +
          `baseline 要求空态给出一个明确的下一步；若确实无事可做，` +
          `请给一个回退动作（例如「清除筛选」或「查看规则」）。`,
      );
    }
  }

  return (
    <div className="grid place-items-center gap-3 rounded-md border border-dashed border-line-strong bg-surface-1 px-4 py-12 text-center">
      {icon && (
        <span aria-hidden className="grid size-11 place-items-center rounded-pill bg-surface-2 text-fg-2">
          {icon}
        </span>
      )}
      <h3 className="text-balance text-md font-semibold">{title}</h3>
      {description && <p className="max-w-96 text-pretty text-sm text-fg-1">{description}</p>}
      {actions && <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * 表格/列表里的一行式空态：不需要插图，但同样应该给出出口。
 * 用于「Panel flush + 列表」结构，替代直接写 <p>暂无…</p>。
 */
export function EmptyRow({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-8 text-center">
      <p className="text-pretty text-sm text-fg-2">{children}</p>
      {action}
    </div>
  );
}
