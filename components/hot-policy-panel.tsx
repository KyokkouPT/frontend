"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { HotPolicy, HotPolicyResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 自动热门策略编辑。
 *
 * 判定口径是 `seeders * 3 + completed`：做种数权重更高，
 * 因为只按下载完成数会选出「下完就跑」的死种。
 *
 * 人工标记（`hot_source = manual`）不会被自动重算覆盖，所以这一页的
 * 「重新计算」按钮只影响自动标记的种子。
 */
export function HotPolicyPanel({
  initial,
  hotCount,
}: {
  initial: HotPolicyResponse;
  hotCount: number;
}) {
  const router = useRouter();

  const [policy, setPolicy] = useState<HotPolicy>(initial.policy);
  const [revision, setRevision] = useState(initial.revision);
  const [pending, setPending] = useState(false);
  const [recomputing, setRecomputing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function update(patch: Partial<HotPolicy>) {
    setPolicy((previous) => ({ ...previous, ...patch }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await apiFetch<HotPolicyResponse>("/api/v1/staff/hot-policy", {
        method: "PUT",
        body: JSON.stringify({ ...policy, revision }),
      });
      setPolicy(saved.policy);
      setRevision(saved.revision);
      setNotice("已保存。下次定时任务或点「重新计算」后生效。");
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

  async function recompute() {
    setRecomputing(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ marked: number; unmarked: number; manualKept: number }>(
        "/api/v1/staff/hot-policy/recompute",
        { method: "POST", body: JSON.stringify({}) },
      );
      setNotice(
        `重算完成：新标记 ${String(result.marked)} 个，清除自动标记 ${String(result.unmarked)} 个，保留人工标记 ${String(result.manualKept)} 个。`,
      );
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "重算失败");
    } finally {
      setRecomputing(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="当前状态"
        right={
          <Badge tone={policy.enabled ? "warn" : "muted"}>
            {policy.enabled ? "已启用" : "已关闭"}
          </Badge>
        }
        description="关闭时定时任务只清除自动标记，人工标记保留"
      >
        <ul className="grid gap-1.5 text-sm text-fg-1">
          <li>
            · 当前被标记为热门的种子：<b className="text-fg-0">{hotCount}</b> 个
          </li>
          <li>
            · 判定口径：<code className="rounded-sm bg-surface-2 px-1">做种数 × 3 + 完成数</code>
          </li>
          <li>· 最多标记：{policy.max_marked} 个</li>
        </ul>
      </Panel>

      <Panel title="评选规则" description="同时满足全部条件的种子才参与评选">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="启用自动热门" htmlFor="hot-enabled">
            <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
              <input
                id="hot-enabled"
                type="checkbox"
                checked={policy.enabled}
                onChange={(event) => update({ enabled: event.target.checked })}
              />
              按规则自动标记热门
            </label>
          </Field>

          <Field label="最多标记" htmlFor="hot-max" hint="1–200">
            <Input
              id="hot-max"
              type="number"
              min={1}
              max={200}
              value={String(policy.max_marked)}
              onChange={(event) =>
                update({ max_marked: Math.min(200, Math.max(1, Number(event.target.value) || 1)) })
              }
            />
          </Field>

          <Field label="最小做种数" htmlFor="hot-min-seeders" hint="过滤掉没人做种的种子">
            <Input
              id="hot-min-seeders"
              type="number"
              min={0}
              value={String(policy.min_seeders)}
              onChange={(event) =>
                update({ min_seeders: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>

          <Field label="最小完成数" htmlFor="hot-min-completed" hint="过滤掉无人下载的种子">
            <Input
              id="hot-min-completed"
              type="number"
              min={0}
              value={String(policy.min_completed)}
              onChange={(event) =>
                update({ min_completed: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>

          <Field
            label="只考虑最近（天）"
            htmlFor="hot-within-days"
            hint="0 表示不限时间"
            className="sm:col-span-2"
          >
            <Input
              id="hot-within-days"
              type="number"
              min={0}
              max={3650}
              value={String(policy.within_days)}
              onChange={(event) =>
                update({ within_days: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "保存中…" : "保存策略"}
        </Button>
        <Button type="button" variant="default" disabled={recomputing} onClick={() => void recompute()}>
          {recomputing ? "计算中…" : "立即重新计算"}
        </Button>
        <span className="text-2xs text-fg-2">当前版本 revision {revision}</span>
      </div>
    </form>
  );
}
