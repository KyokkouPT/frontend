"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Promo, PromoPolicy, PromoPolicyResponse, PromoStackMode } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatBytes } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const PROMO_LABEL: Record<Promo, string> = {
  none: "无",
  free: "免费",
  "2x": "双倍上传",
  "50": "五折",
  "30": "三折",
};

const STACK_LABEL: Record<PromoStackMode, string> = {
  best: "取最优惠（默认）",
  stack: "倍率相乘",
  site_override: "全站覆盖单种",
};

const STACK_HINT: Record<PromoStackMode, string> = {
  best: "多个促销同时适用时，只取对用户最优惠的一个，不叠加。",
  stack: "下载折扣取最优、上传倍率取最大；free 优先于一切。",
  site_override: "全站促销直接覆盖单种促销，自动规则仍参与比较。",
};

/** 把时间戳转成 datetime-local 需要的本地时间字符串。 */
function toLocalInput(timestamp: number | null): string {
  if (timestamp === null) return "";
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * 促销策略编辑。
 *
 * 这一页直接决定 Tracker 流量结算，所以：
 * - 默认全关，页面顶部明确提示「当前状态」；
 * - 保存带 revision 乐观锁，冲突时提示刷新；
 * - 全站促销会改变全站所有种子的生效值，单独加醒目提示。
 */
export function PromoPolicyPanel({ initial }: { initial: PromoPolicyResponse }) {
  const router = useRouter();

  const [policy, setPolicy] = useState<PromoPolicy>(initial.policy);
  const [revision, setRevision] = useState(initial.revision);
  const [siteEndsAt, setSiteEndsAt] = useState(toLocalInput(initial.policy.site_promo_ends_at));
  const [largeThresholdGb, setLargeThresholdGb] = useState(
    initial.policy.large_torrent_bytes > 0
      ? String(Math.round((initial.policy.large_torrent_bytes / 1024 ** 3) * 10) / 10)
      : "0",
  );

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const siteActive = policy.site_promo !== "none";
  const anyAutoRule = policy.random_enabled || policy.large_torrent_promo !== "none";

  function update(patch: Partial<PromoPolicy>) {
    setPolicy((previous) => ({ ...previous, ...patch }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);

    const endsAt = fromLocalInput(siteEndsAt);
    if (siteEndsAt.trim() !== "" && endsAt === null) {
      setError("促销结束时间格式不正确。");
      setPending(false);
      return;
    }
    if (endsAt !== null && endsAt <= Date.now()) {
      setError("促销结束时间必须晚于当前时间。");
      setPending(false);
      return;
    }

    const gb = Number(largeThresholdGb);
    const largeBytes = Number.isFinite(gb) && gb > 0 ? Math.round(gb * 1024 ** 3) : 0;

    try {
      const saved = await apiFetch<PromoPolicyResponse>("/api/v1/staff/promo-policy", {
        method: "PUT",
        body: JSON.stringify({
          ...policy,
          site_promo_ends_at: endsAt,
          large_torrent_bytes: largeBytes,
          revision,
        }),
      });
      setPolicy(saved.policy);
      setRevision(saved.revision);
      setSiteEndsAt(toLocalInput(saved.policy.site_promo_ends_at));
      setNotice("已保存。新策略对后续 announce 立即生效。");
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

  return (
    <form onSubmit={save} className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="当前状态"
        right={
          <Badge tone={siteActive || anyAutoRule ? "warn" : "muted"}>
            {siteActive || anyAutoRule ? "有促销生效中" : "全部关闭"}
          </Badge>
        }
        description="促销直接改变 Tracker 流量结算：免费不计下载、双倍放大上传、折扣按比例减免"
      >
        <ul className="grid gap-1.5 text-sm text-fg-1">
          <li>
            · 全站促销：
            <b className="text-fg-0">{PROMO_LABEL[policy.site_promo]}</b>
            {policy.site_promo_ends_at !== null &&
              `（截止 ${new Date(policy.site_promo_ends_at).toLocaleString("zh-CN")}）`}
          </li>
          <li>
            · 叠加方式：<b className="text-fg-0">{STACK_LABEL[policy.stack_mode]}</b>
          </li>
          <li>
            · 到期转换：<b className="text-fg-0">{PROMO_LABEL[policy.expire_promo]}</b>
          </li>
          <li>
            · 随机促销：
            <b className="text-fg-0">
              {policy.random_enabled ? `命中率 ${String(policy.random_chance_percent)}%` : "关闭"}
            </b>
          </li>
          <li>
            · 大种子自动促销：
            <b className="text-fg-0">
              {policy.large_torrent_promo === "none" || policy.large_torrent_bytes <= 0
                ? "关闭"
                : `≥ ${formatBytes(policy.large_torrent_bytes)} 自动 ${PROMO_LABEL[policy.large_torrent_promo]}`}
            </b>
          </li>
        </ul>
      </Panel>

      <Panel title="全站促销" description="对所有种子生效，会覆盖单种设置的展示">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="全站促销" htmlFor="promo-site">
            <Select
              id="promo-site"
              value={policy.site_promo}
              onChange={(event) => update({ site_promo: event.target.value as Promo })}
            >
              {(Object.keys(PROMO_LABEL) as Promo[]).map((value) => (
                <option key={value} value={value}>
                  {PROMO_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="结束时间"
            htmlFor="promo-site-end"
            hint="留空表示手动关闭前一直有效"
          >
            <Input
              id="promo-site-end"
              type="datetime-local"
              value={siteEndsAt}
              onChange={(event) => setSiteEndsAt(event.target.value)}
            />
          </Field>
        </div>

        {siteActive && (
          <Notice tone="warn" className="mt-3">
            全站促销启用后会改变全站所有种子的流量结算。若结束时间留空，只有手动改回「无」才会停止。
          </Notice>
        )}
      </Panel>

      <Panel title="叠加规则" description="决定多个促销同时适用时如何合并">
        <Field label="叠加方式" htmlFor="promo-stack" hint={STACK_HINT[policy.stack_mode]}>
          <Select
            id="promo-stack"
            value={policy.stack_mode}
            onChange={(event) => update({ stack_mode: event.target.value as PromoStackMode })}
          >
            {(Object.keys(STACK_LABEL) as PromoStackMode[]).map((value) => (
              <option key={value} value={value}>
                {STACK_LABEL[value]}
              </option>
            ))}
          </Select>
        </Field>
      </Panel>

      <Panel title="到期转换" description="单种促销到期后自动变成什么；「无」表示只清空到期时间">
        <Field label="到期后转换为" htmlFor="promo-expire">
          <Select
            id="promo-expire"
            value={policy.expire_promo}
            onChange={(event) => update({ expire_promo: event.target.value as Promo })}
          >
            {(Object.keys(PROMO_LABEL) as Promo[]).map((value) => (
              <option key={value} value={value}>
                {PROMO_LABEL[value]}
              </option>
            ))}
          </Select>
        </Field>
      </Panel>

      <Panel title="自动促销" description="随机促销在上传时抽取一次并固定；大种子按体积自动标记">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="随机促销" htmlFor="promo-random-enabled" hint="只影响新上传的种子，不改已有种子">
            <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
              <input
                id="promo-random-enabled"
                type="checkbox"
                checked={policy.random_enabled}
                onChange={(event) => update({ random_enabled: event.target.checked })}
              />
              启用随机促销
            </label>
          </Field>

          <Field label="命中率（%）" htmlFor="promo-random-chance" hint="0–100">
            <Input
              id="promo-random-chance"
              type="number"
              min={0}
              max={100}
              value={String(policy.random_chance_percent)}
              disabled={!policy.random_enabled}
              onChange={(event) =>
                update({
                  random_chance_percent: Math.min(
                    100,
                    Math.max(0, Number(event.target.value) || 0),
                  ),
                })
              }
            />
          </Field>

          <Field label="大种子阈值（GB）" htmlFor="promo-large-threshold" hint="0 表示关闭">
            <Input
              id="promo-large-threshold"
              type="number"
              min={0}
              step="0.1"
              value={largeThresholdGb}
              onChange={(event) => setLargeThresholdGb(event.target.value)}
            />
          </Field>

          <Field label="大种子自动促销" htmlFor="promo-large-promo">
            <Select
              id="promo-large-promo"
              value={policy.large_torrent_promo}
              onChange={(event) =>
                update({ large_torrent_promo: event.target.value as Promo })
              }
            >
              {(Object.keys(PROMO_LABEL) as Promo[]).map((value) => (
                <option key={value} value={value}>
                  {PROMO_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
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
