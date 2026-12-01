"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientRule, ClientRulesResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { ConfirmDialog } from "./ui/confirm-dialog";

const MODE_HINT: Record<ClientRulesResponse["mode"], string> = {
  off: "不检查任何客户端；下面的规则不会生效。",
  blacklist: "命中「拒绝」规则的客户端被挡；其余放行。",
  whitelist: "只有命中「放行」规则的客户端能连；其余一律拒绝。",
};

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 客户端黑白名单。
 *
 * 规则按 priority 升序，**第一条命中的生效** —— 所以「放行某客户端」只要加一条
 * 更高优先级的 allow 即可，不用去改别的规则。
 *
 * 模式本身存在 Tracker 策略里（同一个 revision 链路），这里单独改会走
 * `/staff/tracker-policy`，避免两处 revision 打架。
 */
export function ClientRulesPanel({
  initial,
  mode,
}: {
  /** 只用到规则列表；模式由 Tracker 策略表单统一保存（同一 revision 链路）。 */
  initial: ClientRulesResponse;
  mode: ClientRulesResponse["mode"];
}) {
  const router = useRouter();
  const [data, setData] = useState<ClientRulesResponse>(initial);
  const [name, setName] = useState("");
  const [pattern, setPattern] = useState("");
  const [action, setAction] = useState<"allow" | "deny">("deny");
  const [priority, setPriority] = useState("100");
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 待删除的规则：有值即打开确认框 */
  const [pendingDelete, setPendingDelete] = useState<ClientRule | null>(null);

  async function reload(): Promise<void> {
    setData(await apiFetch<ClientRulesResponse>("/api/v1/staff/client-rules"));
  }

  async function create(): Promise<void> {
    setPending("create");
    setError(null);
    setNotice(null);
    try {
      await apiPost<{ ok: true; id: number }>("/api/v1/staff/client-rules", {
        name: name.trim(),
        pattern: pattern.trim(),
        action,
        priority: Number(priority) || 0,
        enabled: true,
        comment: comment.trim() || null,
      });
      setName("");
      setPattern("");
      setComment("");
      await reload();
      setNotice("已添加规则");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "添加失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function toggle(rule: ClientRule): Promise<void> {
    setPending(`toggle-${String(rule.id)}`);
    setError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/staff/client-rules/${String(rule.id)}`, {
        method: "PUT",
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      await reload();
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "更新失败"));
    } finally {
      setPending(null);
    }
  }

  async function remove(rule: ClientRule): Promise<void> {
    setPending(`delete-${String(rule.id)}`);
    setError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/staff/client-rules/${String(rule.id)}`, {
        method: "DELETE",
        body: JSON.stringify({}),
      });
      await reload();
      setNotice("已删除规则");
      setPendingDelete(null);
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "删除失败"));
    } finally {
      setPending(null);
    }
  }

  return (
    <Panel
      title="客户端黑白名单"
      description="按客户端家族/名称匹配；规则按优先级升序，第一条命中的生效"
    >
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-2">当前模式</span>
          <Badge tone={mode === "off" ? "muted" : "warn"}>{mode}</Badge>
          <span className="text-2xs text-fg-2">{MODE_HINT[mode]}</span>
          <span className="ml-auto text-2xs text-fg-2">在下方「Tracker 策略」里切换模式</span>
        </div>

        <div className="grid gap-3 rounded-md border border-line bg-surface-1 p-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="名称" htmlFor="client-rule-name" required>
            <Input
              id="client-rule-name"
              value={name}
              placeholder="禁迅雷"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field
            label="匹配正则"
            htmlFor="client-rule-pattern"
            required
            hint="对家族键和展示名匹配，如 xunlei / qbittorrent|deluge"
          >
            <Input
              id="client-rule-pattern"
              value={pattern}
              placeholder="xunlei"
              onChange={(event) => setPattern(event.target.value)}
            />
          </Field>
          <Field label="动作" htmlFor="client-rule-action">
            <Select
              id="client-rule-action"
              value={action}
              onChange={(event) => setAction(event.target.value as "allow" | "deny")}
            >
              <option value="deny">拒绝</option>
              <option value="allow">放行</option>
            </Select>
          </Field>
          <Field label="优先级" htmlFor="client-rule-priority" hint="越小越先匹配">
            <Input
              id="client-rule-priority"
              type="number"
              min={0}
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            />
          </Field>
          <Field label="备注" htmlFor="client-rule-comment">
            <Input
              id="client-rule-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </Field>
          <div className="sm:col-span-2 lg:col-span-5">
            <Button
              type="button"
              variant="primary"
              disabled={pending !== null || name.trim() === "" || pattern.trim() === ""}
              onClick={() => void create()}
            >
              {pending === "create" ? "添加中…" : "添加规则"}
            </Button>
          </div>
        </div>

        {data.items.length === 0 ? (
          <EmptyState
            title="还没有规则"
            description="模式为 off 时规则不生效；切到 blacklist / whitelist 后才开始拦截。"
          />
        ) : (
          <ul className="divide-y divide-line rounded-md border border-line">
            {data.items.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <Badge tone={rule.action === "deny" ? "danger" : "ok"}>
                  {rule.action === "deny" ? "拒绝" : "放行"}
                </Badge>
                <span className="text-sm font-medium">{rule.name}</span>
                <code className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-2xs">{rule.pattern}</code>
                <span className="text-2xs text-fg-2">#{rule.priority}</span>
                {!rule.enabled && <Badge tone="muted">已停用</Badge>}
                {rule.comment && <span className="text-2xs text-fg-2">{rule.comment}</span>}
                <span className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    className="text-2xs text-accent hover:underline"
                    disabled={pending !== null}
                    onClick={() => void toggle(rule)}
                  >
                    {rule.enabled ? "停用" : "启用"}
                  </button>
                  <button
                    type="button"
                    className="text-2xs text-danger/80 hover:text-danger"
                    disabled={pending !== null}
                    onClick={() => setPendingDelete(rule)}
                  >
                    删除
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title={pendingDelete ? `删除规则「${pendingDelete.name}」？` : "删除规则"}
        description="删除后该规则立即失效，Tracker 会在下一个 announce 上按剩余规则判定。"
        confirmLabel="删除规则"
        pending={pending !== null}
        onConfirm={() => {
          if (pendingDelete) void remove(pendingDelete);
        }}
      />
    </Panel>
  );
}
