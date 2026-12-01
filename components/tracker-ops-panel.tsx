"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  TrackerPolicy,
  TrackerPolicyResponse,
  TrackerUrlItem,
} from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const CLIENT_MODE_LABEL: Record<TrackerPolicy["client_mode"], string> = {
  off: "off — 不检查客户端（默认）",
  blacklist: "blacklist — 命中「拒绝」规则的客户端被挡",
  whitelist: "whitelist — 只有命中「放行」规则才能连",
};

const ACTION_LABEL: Record<TrackerPolicy["dead_action"], string> = {
  mark: "只标记（列表显示「死种」，仍可见）",
  delete: "同时软删除（对外隐藏，可恢复）",
};

/**
 * Tracker 运营设置。
 *
 * 三组配置默认全关：announce 日志写库开销大、死种删除会隐藏内容，
 * 都属于运营决策，所以页面顶部明确显示当前状态。
 */
export function TrackerOpsPanel({
  initialPolicy,
  initialUrls,
}: {
  initialPolicy: TrackerPolicyResponse;
  initialUrls: TrackerUrlItem[];
}) {
  const router = useRouter();

  const [policy, setPolicy] = useState<TrackerPolicy>(initialPolicy.policy);
  const [revision, setRevision] = useState(initialPolicy.revision);
  const [urls, setUrls] = useState<TrackerUrlItem[]>(initialUrls);

  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newUrl, setNewUrl] = useState("");
  const [newLabel, setNewLabel] = useState("");

  function update(patch: Partial<TrackerPolicy>) {
    setPolicy((previous) => ({ ...previous, ...patch }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await apiFetch<TrackerPolicyResponse>("/api/v1/staff/tracker-policy", {
        method: "PUT",
        body: JSON.stringify({ ...policy, revision }),
      });
      setPolicy(saved.policy);
      setRevision(saved.revision);
      setNotice("已保存。下次定时任务或点「立即执行」后生效。");
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(
          caught.code === "revision_conflict"
            ? "策略已被其他管理员修改，请刷新页面后重新编辑。"
            : (caught.fields?.[0]?.message ?? caught.message),
        );
      } else {
        setError("保存失败，请稍后重试");
      }
    } finally {
      setPending(false);
    }
  }

  async function runAction(key: string, path: string, label: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<Record<string, number>>(path, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const summary = Object.entries(result)
        .map(([name, value]) => `${name} ${String(value)}`)
        .join("，");
      setNotice(`${label}完成：${summary || "无变更"}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : `${label}失败`);
    } finally {
      setBusy(null);
    }
  }

  async function addUrl(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("add-url");
    setError(null);
    setNotice(null);
    try {
      await apiPost("/api/v1/staff/tracker-urls", {
        url: newUrl.trim(),
        ...(newLabel.trim() ? { label: newLabel.trim() } : {}),
      });
      setNewUrl("");
      setNewLabel("");
      setNotice("已添加 Tracker 地址。");
      const refreshed = await apiFetch<{ items: TrackerUrlItem[] }>("/api/v1/staff/tracker-urls");
      setUrls(refreshed.items);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? (caught.fields?.[0]?.message ?? caught.message) : "添加失败");
    } finally {
      setBusy(null);
    }
  }

  async function toggleUrl(item: TrackerUrlItem) {
    setBusy(`url-${String(item.id)}`);
    setError(null);
    try {
      await apiFetch(`/api/v1/staff/tracker-urls/${String(item.id)}`, {
        method: "PUT",
        body: JSON.stringify({ enabled: !item.enabled }),
      });
      setUrls((previous) =>
        previous.map((entry) =>
          entry.id === item.id ? { ...entry, enabled: !entry.enabled } : entry,
        ),
      );
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "更新失败");
    } finally {
      setBusy(null);
    }
  }

  async function removeUrl(item: TrackerUrlItem) {
    setBusy(`url-${String(item.id)}`);
    setError(null);
    try {
      await apiFetch(`/api/v1/staff/tracker-urls/${String(item.id)}`, { method: "DELETE" });
      setUrls((previous) => previous.filter((entry) => entry.id !== item.id));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "删除失败");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <form onSubmit={save} className="grid gap-4">
        <Panel
          title="客户端准入"
          right={<Badge tone={policy.client_mode === "off" ? "muted" : "warn"}>{policy.client_mode}</Badge>}
          description="拦截在某些客户端上作弊/超速的实现；默认 off，规则在下方「客户端黑白名单」里维护"
        >
          <Field
            label="模式"
            htmlFor="tracker-client-mode"
            hint="off 不影响任何现有客户端；改完记得点本页的保存"
          >
            <Select
              id="tracker-client-mode"
              value={policy.client_mode}
              onChange={(event) =>
                update({ client_mode: event.target.value as TrackerPolicy["client_mode"] })
              }
            >
              {(Object.keys(CLIENT_MODE_LABEL) as TrackerPolicy["client_mode"][]).map((mode) => (
                <option key={mode} value={mode}>
                  {CLIENT_MODE_LABEL[mode]}
                </option>
              ))}
            </Select>
          </Field>
        </Panel>

        <Panel
          title="announce 日志"
          right={<Badge tone={policy.announce_log_enabled ? "warn" : "muted"}>
            {policy.announce_log_enabled ? "已开启" : "已关闭"}
          </Badge>}
          description="记录每次 announce 的事件、流量与客户端；写库开销较大，默认关闭"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="启用日志" htmlFor="tracker-log-enabled" hint="开启后每次 announce 都会写一行">
              <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
                <input
                  id="tracker-log-enabled"
                  type="checkbox"
                  checked={policy.announce_log_enabled}
                  onChange={(event) => update({ announce_log_enabled: event.target.checked })}
                />
                写入 announce 日志
              </label>
            </Field>

            <Field label="保留天数" htmlFor="tracker-log-retention" hint="1–90 天，超期由定时任务清理">
              <Input
                id="tracker-log-retention"
                type="number"
                min={1}
                max={90}
                value={String(policy.announce_log_retention_days)}
                onChange={(event) =>
                  update({
                    announce_log_retention_days: Math.min(
                      90,
                      Math.max(1, Number(event.target.value) || 1),
                    ),
                  })
                }
              />
            </Field>
          </div>
        </Panel>

        <Panel
          title="死种清理"
          right={<Badge tone={policy.dead_torrent_enabled ? "warn" : "muted"}>
            {policy.dead_torrent_enabled ? "已开启" : "已关闭"}
          </Badge>}
          description="长期无做种的种子；判定后按选择的动作处理"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="启用清理" htmlFor="tracker-dead-enabled">
              <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
                <input
                  id="tracker-dead-enabled"
                  type="checkbox"
                  checked={policy.dead_torrent_enabled}
                  onChange={(event) => update({ dead_torrent_enabled: event.target.checked })}
                />
                按规则清理死种
              </label>
            </Field>

            <Field label="多少天无做种算死种" htmlFor="tracker-dead-days" hint="按发布时间计算">
              <Input
                id="tracker-dead-days"
                type="number"
                min={1}
                max={3650}
                value={String(policy.dead_after_days)}
                onChange={(event) =>
                  update({ dead_after_days: Math.max(1, Number(event.target.value) || 1) })
                }
              />
            </Field>

            <Field label="允许的滞留下载数" htmlFor="tracker-dead-leechers" hint="0 表示只清理完全没有 peer 的种子">
              <Input
                id="tracker-dead-leechers"
                type="number"
                min={0}
                value={String(policy.dead_min_seeders)}
                onChange={(event) =>
                  update({ dead_min_seeders: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>

            <Field label="处理方式" htmlFor="tracker-dead-action" hint={ACTION_LABEL[policy.dead_action]}>
              <Select
                id="tracker-dead-action"
                value={policy.dead_action}
                onChange={(event) =>
                  update({ dead_action: event.target.value as TrackerPolicy["dead_action"] })
                }
              >
                <option value="mark">只标记</option>
                <option value="delete">同时软删除</option>
              </Select>
            </Field>
          </div>

          {policy.dead_torrent_enabled && policy.dead_action === "delete" && (
            <Notice tone="warn" className="mt-3">
              会对外隐藏符合条件的老种子。标记与删除都会写审计，删除可通过种子管理页恢复。
            </Notice>
          )}
        </Panel>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" size="lg" disabled={pending}>
            {pending ? "保存中…" : "保存策略"}
          </Button>
          <Button
            type="button"
            variant="default"
            disabled={busy !== null}
            onClick={() =>
              void runAction("dead", "/api/v1/staff/tracker-policy/dead-cleanup", "死种清理")
            }
          >
            {busy === "dead" ? "执行中…" : "立即清理死种"}
          </Button>
          <Button
            type="button"
            variant="default"
            disabled={busy !== null}
            onClick={() =>
              void runAction("prune", "/api/v1/staff/tracker-policy/prune-logs", "日志清理")
            }
          >
            {busy === "prune" ? "清理中…" : "清理过期日志"}
          </Button>
          <span className="text-2xs text-fg-2">当前版本 revision {revision}</span>
        </div>
      </form>

      <Panel title="多 Tracker 地址" description="在客户端配置页展示的备用 Tracker 列表">
        {urls.length === 0 ? (
          <p className="text-sm text-fg-2">还没有添加备用 Tracker 地址。</p>
        ) : (
          <ul className="mb-4 grid gap-1.5">
            {urls.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge tone={item.enabled ? "ok" : "muted"}>{item.protocol.toUpperCase()}</Badge>
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{item.url}</span>
                {item.label && <span className="text-2xs text-fg-2">{item.label}</span>}
                <button
                  type="button"
                  disabled={busy === `url-${String(item.id)}`}
                  onClick={() => void toggleUrl(item)}
                  className="text-2xs text-accent hover:underline"
                >
                  {item.enabled ? "下线" : "上线"}
                </button>
                <button
                  type="button"
                  disabled={busy === `url-${String(item.id)}`}
                  onClick={() => void removeUrl(item)}
                  className="text-2xs text-danger hover:underline"
                >
                  删除
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addUrl} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
          <Field label="地址" htmlFor="tracker-url-new" required hint="http:// / https:// / udp://">
            <Input
              id="tracker-url-new"
              value={newUrl}
              onChange={(event) => setNewUrl(event.target.value)}
              placeholder="https://tracker.example.com/announce"
              required
            />
          </Field>
          <Field label="备注" htmlFor="tracker-url-label">
            <Input
              id="tracker-url-label"
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
              placeholder="可选"
            />
          </Field>
          <Button type="submit" variant="default" disabled={busy === "add-url"}>
            {busy === "add-url" ? "添加中…" : "添加"}
          </Button>
        </form>
      </Panel>
    </div>
  );
}
