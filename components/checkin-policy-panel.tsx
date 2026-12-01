"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CheckinPolicy, CheckinPolicyResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatBonus } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const OFFSET_PRESETS = [
  { value: 480, label: "东八区（UTC+8）" },
  { value: 0, label: "UTC" },
  { value: -300, label: "美东（UTC-5）" },
  { value: 540, label: "日本（UTC+9）" },
] as const;

/**
 * 签到策略编辑。
 *
 * 奖励模型：首日 base，连续每天 +increment，上限 max；断签回到 base。
 * 页面里实时展示前 8 天的奖励曲线，避免管理员只能靠心算判断配置是否合理。
 */
export function CheckinPolicyPanel({ initial }: { initial: CheckinPolicyResponse }) {
  const router = useRouter();

  const [policy, setPolicy] = useState<CheckinPolicy>(initial.policy);
  const [revision, setRevision] = useState(initial.revision);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function update(patch: Partial<CheckinPolicy>) {
    setPolicy((previous) => ({ ...previous, ...patch }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await apiFetch<CheckinPolicyResponse>("/api/v1/staff/checkin-policy", {
        method: "PUT",
        body: JSON.stringify({ ...policy, revision }),
      });
      setPolicy(saved.policy);
      setRevision(saved.revision);
      setNotice(
        saved.policy.enabled
          ? "已保存。签到入口已对用户开放。"
          : "已保存。签到功能当前关闭，用户看不到入口。",
      );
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

  // 前 8 天的奖励预览
  const preview = Array.from({ length: 8 }, (_, index) => {
    const streak = index + 1;
    const base = Math.min(
      policy.max_reward,
      Math.max(policy.base_reward, policy.base_reward + (streak - 1) * policy.increment),
    );
    const bonus = policy.streak_bonuses
      .filter((item) => item.days === streak)
      .reduce((sum, item) => sum + item.bonus, 0);
    return { streak, total: base + bonus, bonus };
  });

  return (
    <form onSubmit={save} className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="当前状态"
        right={
          <Badge tone={policy.enabled ? "ok" : "muted"}>
            {policy.enabled ? "已启用" : "已关闭"}
          </Badge>
        }
        description="关闭时用户看不到签到入口，已产生的记录与账本保留"
      >
        <div className="grid gap-2">
          <p className="text-sm text-fg-1">
            前 8 天奖励：
            {preview.map((item) => (
              <span key={item.streak} className="ml-1.5 inline-flex items-baseline gap-0.5">
                <b className="font-mono text-fg-0">{formatBonus(item.total)}</b>
                {item.bonus > 0 && <span className="text-2xs text-warn">+阶梯</span>}
              </span>
            ))}
          </p>
          <p className="text-2xs text-fg-2">
            首日 {formatBonus(policy.base_reward)}，每天递增 {formatBonus(policy.increment)}，
            上限 {formatBonus(policy.max_reward)}。
          </p>
        </div>
      </Panel>

      <Panel title="基础奖励" description="按连续天数递增；断签后从首日重新计算">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="启用签到" htmlFor="checkin-enabled">
            <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
              <input
                id="checkin-enabled"
                type="checkbox"
                checked={policy.enabled}
                onChange={(event) => update({ enabled: event.target.checked })}
              />
              对用户开放签到
            </label>
          </Field>

          <Field label="基准时区" htmlFor="checkin-timezone" hint="决定「今天」按哪个时区算">
            <select
              id="checkin-timezone"
              value={String(policy.timezone_offset_minutes)}
              onChange={(event) => update({ timezone_offset_minutes: Number(event.target.value) })}
              className="h-10 w-full cursor-pointer rounded-sm border border-line bg-surface-0 px-3 text-sm text-fg-0 md:h-(--control-h-md)"
            >
              {OFFSET_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="首日奖励" htmlFor="checkin-base" hint="首日或断签后第一天的奖励">
            <Input
              id="checkin-base"
              type="number"
              min={0}
              step="0.1"
              value={String(policy.base_reward)}
              onChange={(event) =>
                update({ base_reward: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>

          <Field label="每日递增" htmlFor="checkin-increment" hint="连续签到每天增加的量">
            <Input
              id="checkin-increment"
              type="number"
              min={0}
              step="0.1"
              value={String(policy.increment)}
              onChange={(event) =>
                update({ increment: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>

          <Field label="单日上限" htmlFor="checkin-max" hint="基础奖励不会超过这个值">
            <Input
              id="checkin-max"
              type="number"
              min={0}
              step="0.1"
              value={String(policy.max_reward)}
              onChange={(event) =>
                update({ max_reward: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>

          <Field label="补签单价" htmlFor="checkin-makeup" hint="0 表示关闭补签">
            <Input
              id="checkin-makeup"
              type="number"
              min={0}
              step="0.1"
              value={String(policy.makeup_price)}
              onChange={(event) =>
                update({ makeup_price: Math.max(0, Number(event.target.value) || 0) })
              }
            />
          </Field>
        </div>
      </Panel>

      <Panel
        title="连续天数阶梯"
        description="连续到指定天数当天额外发一笔；不影响基础奖励"
      >
        {policy.streak_bonuses.length === 0 ? (
          <p className="text-sm text-fg-2">还没有阶梯奖励。</p>
        ) : (
          <ul className="mb-3 grid gap-1.5">
            {policy.streak_bonuses.map((item, index) => (
              <li key={`${String(item.days)}-${String(index)}`} className="flex items-center gap-2 text-sm">
                <span className="text-fg-1">
                  连续 <b className="text-fg-0">{item.days}</b> 天额外
                </span>
                <b className="font-mono text-accent">{formatBonus(item.bonus)}</b>
                <button
                  type="button"
                  onClick={() =>
                    setPolicy((previous) => ({
                      ...previous,
                      streak_bonuses: previous.streak_bonuses.filter((_, i) => i !== index),
                    }))
                  }
                  className="ml-auto text-2xs text-danger hover:underline"
                >
                  删除
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button
          type="button"
          variant="default"
          disabled={policy.streak_bonuses.length >= 20}
          onClick={() => {
            const last = policy.streak_bonuses.at(-1)?.days ?? 0;
            setPolicy((previous) => ({
              ...previous,
              streak_bonuses: [
                ...previous.streak_bonuses,
                { days: Math.min(3650, last + 7 || 7), bonus: 20 },
              ],
            }));
          }}
        >
          + 添加阶梯
        </Button>
      </Panel>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "保存中…" : "保存策略"}
        </Button>
        <span className="text-2xs text-fg-2">当前版本 revision {revision}</span>
      </div>
    </form>
  );
}
