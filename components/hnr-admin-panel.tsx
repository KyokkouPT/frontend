"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  HnrObligationItem,
  HnrObligationsResponse,
  HnrPoliciesResponse,
  HnrPolicy,
  UpdateHnrPolicyBody,
} from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatDateTime, formatDuration } from "@/lib/format";
import { Badge, type BadgeTone } from "./ui/badge";
import { Button } from "./ui/button";
import { DataTable, TBody, TD, TH, THead, TR } from "./ui/data-table";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  inspecting: { label: "考察中", tone: "accent" },
  unreached: { label: "未达标", tone: "danger" },
  reached: { label: "已达标", tone: "ok" },
  pardoned: { label: "已豁免", tone: "muted" },
  voided: { label: "已作废", tone: "muted" },
};

const STATUS_FILTERS = [
  { value: "", label: "全部状态" },
  { value: "inspecting", label: "考察中" },
  { value: "unreached", label: "未达标" },
  { value: "reached", label: "已达标" },
  { value: "pardoned", label: "已豁免" },
  { value: "voided", label: "已作废" },
] as const;

type PolicyDraft = {
  id: number;
  enabled: boolean;
  include_rate: number;
  min_download: number;
  seed_seconds: number;
  deadline_days: number;
  requirement: "seed_time" | "ratio" | "either" | "both";
  min_ratio: string;
  /** 豁免用户 id（输入框里存字符串，提交时才转数字） */
  exempt_user_ids: string;
  exempt_class_slugs: string[];
};

const DAY = 86_400;

function toDraft(policy: HnrPolicy): PolicyDraft {
  return {
    id: policy.id,
    enabled: policy.enabled,
    include_rate: policy.include_rate,
    min_download: policy.min_download,
    seed_seconds: policy.seed_seconds,
    deadline_days: policy.deadline_days,
    requirement: policy.requirement,
    min_ratio: String(policy.min_ratio),
    exempt_user_ids: policy.exempt_users.map((item) => String(item.id)).join(", "),
    exempt_class_slugs: policy.exempt_classes.map((item) => item.slug),
  };
}

/**
 * H&R 站务面板。
 *
 * 两块：策略（全局 + 各分区）和义务列表（筛选 + 单条/批量豁免）。
 *
 * 豁免是处罚类动作，所以理由必填（≥2 字）且后端写审计；
 * `reached` / `pardoned` 的记录前端直接禁用勾选，不制造会被跳过的无效操作。
 */
export function HnrAdminPanel({
  policies,
  initialObligations,
  sections,
  classes,
  canEditPolicy,
  globalEnabled,
  allowNewPolicies,
}: {
  policies: HnrPoliciesResponse;
  initialObligations: HnrObligationsResponse;
  sections: { slug: string; name: string }[];
  classes: { slug: string; name: string; exemptHr: boolean }[];
  /** 没有 `staff.settings` 时只读展示，避免点出一个必然 403 的保存。 */
  canEditPolicy: boolean;
  /** 全站总开关（站点设置里）。 */
  globalEnabled: boolean;
  /** 是否允许新建策略（站点设置里）。 */
  allowNewPolicies: boolean;
}) {
  const router = useRouter();

  const allowNew = canEditPolicy && allowNewPolicies;

  /* ---------------- 策略 ---------------- */

  const [drafts, setDrafts] = useState<Record<string, PolicyDraft>>(() => {
    const entries = policies.items.map(
      (policy) => [policy.section_slug ?? "", toDraft(policy)] as const,
    );
    return Object.fromEntries(entries);
  });
  const [policySaving, setPolicySaving] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [policyNotice, setPolicyNotice] = useState<string | null>(null);

  function updateDraft(key: string, patch: Partial<PolicyDraft>) {
    setDrafts((previous) => {
      const base = previous[key] ?? {
        id: 0,
        enabled: true,
        include_rate: 100,
        min_download: 0,
        seed_seconds: 259_200,
        deadline_days: 14,
        requirement: "seed_time",
        min_ratio: "1",
        exempt_user_ids: "",
        exempt_class_slugs: [],
      };
      return { ...previous, [key]: { ...base, ...patch } };
    });
  }

  async function savePolicy(sectionSlug: string | null) {
    const key = sectionSlug ?? "";
    const draft = drafts[key];
    if (!draft) return;

    setPolicySaving(key);
    setPolicyError(null);
    setPolicyNotice(null);
    try {
      const ids = draft.exempt_user_ids
        .split(/[\s,，]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .map((item) => Number(item));
      if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
        setPolicyError("豁免用户只能填用户 id（数字），多个用逗号分隔");
        setPolicySaving(null);
        return;
      }

      const body: UpdateHnrPolicyBody = {
        section_slug: sectionSlug,
        enabled: draft.enabled,
        include_rate: Math.min(100, Math.max(0, Math.floor(draft.include_rate))),
        min_download: Math.max(0, Math.floor(draft.min_download)),
        seed_seconds: Math.max(0, Math.floor(draft.seed_seconds)),
        deadline_days: Math.max(1, Math.floor(draft.deadline_days)),
        requirement: draft.requirement,
        min_ratio: Number(draft.min_ratio) || 0,
        exempt_user_ids: ids,
        exempt_class_slugs: draft.exempt_class_slugs,
      };
      await apiFetch<{ ok: true }>("/api/v1/staff/hnr/policies", {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setPolicyNotice(
        `已保存${sectionSlug === null ? "全局" : `分区 ${sectionSlug}`}策略。新策略从下一条义务开始生效，已有义务保持创建时的要求。`,
      );
      router.refresh();
    } catch (caught) {
      setPolicyError(caught instanceof ApiClientError ? caught.message : "保存失败，请稍后重试");
    } finally {
      setPolicySaving(null);
    }
  }

  const sectionOptions = useMemo(() => {
    const known = new Set(Object.keys(drafts).filter((key) => key !== ""));
    return sections.filter((section) => !known.has(section.slug));
  }, [drafts, sections]);

  /**
   * 策略卡片 = 已有策略 + 本次新加的分区草稿。
   *
   * 只遍历 `policies.items` 会让"点了 + 分区"之后什么都不出现 ——
   * 新草稿在 drafts 里但没有对应的 policy 行（已踩过）。
   */
  const cards = useMemo(() => {
    const list = policies.items.map((policy) => ({
      key: policy.section_slug ?? "",
      sectionSlug: policy.section_slug,
      title: policy.section_name ?? "全局策略",
      isGlobal: policy.section_id === null,
      exemptUsers: policy.exempt_users,
    }));
    const known = new Set(list.map((card) => card.key));
    for (const key of Object.keys(drafts)) {
      if (known.has(key)) continue;
      const section = sections.find((item) => item.slug === key);
      list.push({
        key,
        // 空 key 就是全局策略：必须传 null，空字符串会被后端当成"分区 ''"。
        sectionSlug: key === "" ? null : key,
        title: key === "" ? "全局策略" : (section?.name ?? key),
        isGlobal: key === "",
        exemptUsers: [] as { id: number; username: string | null }[],
      });
    }
    return list;
  }, [policies.items, drafts, sections]);

  /* ---------------- 义务列表 ---------------- */

  const [items, setItems] = useState<HnrObligationItem[]>(initialObligations.items);
  const [nextCursor, setNextCursor] = useState<number | null>(initialObligations.next_cursor);
  const [counts, setCounts] = useState(initialObligations.counts);
  const [status, setStatus] = useState("");
  const [username, setUsername] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 可勾选 = 能被豁免或能被撤销的记录；reached 既不需要豁免也无法撤销。
  const selectable = items.filter((item) => item.status !== "reached");
  const selectedPardoned = items.filter(
    (item) => selected.has(item.id) && item.status === "pardoned",
  ).length;
  const selectedActionable = items.filter(
    (item) =>
      selected.has(item.id) && (item.status === "inspecting" || item.status === "unreached"),
  ).length;

  async function reload(cursor?: number) {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (username.trim()) params.set("username", username.trim());
      if (cursor !== undefined) params.set("before", String(cursor));
      params.set("limit", "50");

      const data = await apiFetch<HnrObligationsResponse>(
        `/api/v1/staff/hnr/obligations?${params.toString()}`,
      );
      setItems(cursor === undefined ? data.items : [...items, ...data.items]);
      setNextCursor(data.next_cursor);
      setCounts(data.counts);
      setSelected(new Set());
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  function toggle(id: number) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((previous) =>
      previous.size === selectable.length ? new Set() : new Set(selectable.map((item) => item.id)),
    );
  }

  async function pardon(ids: number[]) {
    if (reason.trim().length < 2) {
      setError("请填写豁免理由（至少 2 个字）");
      return;
    }
    setActing(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ pardoned: number; skipped: { id: number; reason: string }[] }>(
        "/api/v1/staff/hnr/obligations/pardon-bulk",
        {
          method: "POST",
          body: JSON.stringify({ ids, reason: reason.trim() }),
        },
      );
      const message =
        result.skipped.length === 0
          ? `已豁免 ${String(result.pardoned)} 条。`
          : `已豁免 ${String(result.pardoned)} 条，跳过 ${String(result.skipped.length)} 条：${result.skipped
              .map((item) => `#${String(item.id)} ${item.reason}`)
              .join("；")}`;
      setReason("");
      // 必须先 reload 再 setNotice：reload 会清空 notice（踩过，点了看不到反馈）。
      await reload();
      setNotice(message);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "豁免失败，请稍后重试");
    } finally {
      setActing(false);
    }
  }

  async function revoke(ids: number[]) {
    if (reason.trim().length < 2) {
      setError("请填写撤销理由（至少 2 个字）");
      return;
    }
    setActing(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ revoked: number; skipped: { id: number; reason: string }[] }>(
        "/api/v1/staff/hnr/obligations/revoke-bulk",
        {
          method: "POST",
          body: JSON.stringify({ ids, reason: reason.trim() }),
        },
      );
      const message =
        result.skipped.length === 0
          ? `已撤销 ${String(result.revoked)} 条豁免。`
          : `已撤销 ${String(result.revoked)} 条，跳过 ${String(result.skipped.length)} 条：${result.skipped
              .map((item) => `#${String(item.id)} ${item.reason}`)
              .join("；")}`;
      setReason("");
      await reload();
      setNotice(message);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "撤销失败，请稍后重试");
    } finally {
      setActing(false);
    }
  }

  async function settle() {
    setActing(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ ok: true; changed: number }>("/api/v1/staff/hnr/settle", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const message = `结算完成，${String(result.changed)} 条记录状态变化。`;
      await reload();
      setNotice(message);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "结算失败，请稍后重试");
    } finally {
      setActing(false);
    }
  }

  /* ---------------- 渲染 ---------------- */

  const total =
    counts.inspecting + counts.unreached + counts.reached + counts.pardoned + counts.voided;

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="策略"
        description="分区策略优先于全局；关闭后该分区不再产生新记录。触发门槛由「完成率」和「最小下载量」共同决定，两个都要满足。"
      >
        {policyError && <Notice tone="warn">{policyError}</Notice>}
        {policyNotice && <Notice tone="info">{policyNotice}</Notice>}

        {!globalEnabled && (
          <Notice tone="warn">
            全站 H&amp;R 已关闭（站点设置 → H&amp;R）：不会产生新的义务，已有义务照常结算。
          </Notice>
        )}

        <div className="grid gap-4">
          {cards.map((card) => {
            const key = card.key;
            const draft = drafts[key];
            if (!draft) return null;
            return (
              <div key={key || "global"} className="rounded-md border border-line bg-surface-1 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-fg-0">{card.title}</span>
                    <Badge tone={card.isGlobal ? "outline" : "default"}>
                      {card.isGlobal ? "默认" : card.key}
                    </Badge>
                    {!draft.enabled && <Badge tone="muted">已关闭</Badge>}
                  </div>
                  {canEditPolicy && (
                    <Button
                      type="button"
                      variant="default"
                      disabled={policySaving === key}
                      onClick={() => void savePolicy(card.sectionSlug)}
                    >
                      {policySaving === key ? "保存中…" : "保存"}
                    </Button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                  <Field label="启用" htmlFor={`hnr-enabled-${key || "global"}`}>
                    <label className="flex h-9 items-center gap-2 text-sm text-fg-1">
                      <input
            id={`hnr-enabled-${key || "global"}`}
            type="checkbox"
            className="size-4 "
            checked={draft.enabled}
            disabled={!canEditPolicy}
            onChange={(event) => updateDraft(key, { enabled: event.target.checked })}
                      />
                      {draft.enabled ? "开启" : "关闭"}
                    </label>
                  </Field>

                  <Field
                    label="完成率（%）"
                    htmlFor={`hnr-rate-${key || "global"}`}
                    hint="按种子自身大小算：100 = 下完整颗才产生义务；0 = 关闭比例门槛"
                  >
                    <Input
                      id={`hnr-rate-${key || "global"}`}
                      type="number"
                      min={0}
                      max={100}
                      disabled={!canEditPolicy}
                      value={draft.include_rate}
                      onChange={(event) =>
                        updateDraft(key, { include_rate: Number(event.target.value) })
                      }
                    />
                  </Field>

                  <Field
                    label="最小下载量（字节）"
                    htmlFor={`hnr-min-${key || "global"}`}
                    hint="小于这个量的种子不追究；0 = 关闭绝对门槛"
                  >
                    <Input
                      id={`hnr-min-${key || "global"}`}
                      disabled={!canEditPolicy}
                      type="number"
                      min={0}
                      value={draft.min_download}
                      onChange={(event) =>
                        updateDraft(key, { min_download: Number(event.target.value) })
                      }
                    />
                  </Field>

                  <Field
                    label="应做种小时数"
                    htmlFor={`hnr-seed-${key || "global"}`}
                    hint={
                      draft.requirement === "ratio"
                        ? "当前模式不看做种时长"
                        : `约 ${formatDuration(draft.seed_seconds)}`
                    }
                  >
                    <Input
                      id={`hnr-seed-${key || "global"}`}
                      // 与分享率框对称：模式不需要这个指标时禁用，避免让人以为填了有效。
                      disabled={!canEditPolicy || draft.requirement === "ratio"}
                      type="number"
                      min={0}
                      value={Math.round(draft.seed_seconds / 3600)}
                      onChange={(event) =>
                        updateDraft(key, { seed_seconds: Number(event.target.value) * 3600 })
                      }
                    />
                  </Field>

                  <Field
                    label="考察期（天）"
                    htmlFor={`hnr-deadline-${key || "global"}`}
                    hint="超期仍未达标即记为未达标"
                  >
                    <Input
                      id={`hnr-deadline-${key || "global"}`}
                      disabled={!canEditPolicy}
                      type="number"
                      min={1}
                      value={draft.deadline_days}
                      onChange={(event) =>
                        updateDraft(key, { deadline_days: Number(event.target.value) })
                      }
                    />
                  </Field>

                  <Field
                    label="达标条件"
                    htmlFor={`hnr-requirement-${key || "global"}`}
                    hint="两个指标如何组合才算达标"
                  >
                    <Select
                      id={`hnr-requirement-${key || "global"}`}
                      disabled={!canEditPolicy}
                      value={draft.requirement}
                      onChange={(event) =>
                        updateDraft(key, {
                          requirement: event.target.value as PolicyDraft["requirement"],
                        })
                      }
                    >
                      <option value="seed_time">只做种时长</option>
                      <option value="ratio">只分享率</option>
                      <option value="either">任一满足即可</option>
                      <option value="both">两者都要满足</option>
                    </Select>
                  </Field>

                  <Field
                    label="分享率门槛"
                    htmlFor={`hnr-ratio-${key || "global"}`}
                    hint={
                      draft.requirement === "seed_time"
                        ? "当前模式不看分享率"
                        : "按这颗种子的累计上传/下载计算，不是全站分享率"
                    }
                  >
                    <Input
                      id={`hnr-ratio-${key || "global"}`}
                      disabled={!canEditPolicy || draft.requirement === "seed_time"}
                      type="number"
                      min={0}
                      step={0.1}
                      value={draft.min_ratio}
                      onChange={(event) => updateDraft(key, { min_ratio: event.target.value })}
                    />
                  </Field>
                </div>

                {/* 豁免名单：命中任一即不产生新义务（已有义务不受影响）。 */}
                <div className="mt-3 grid gap-3 border-t border-line pt-3 lg:grid-cols-2">
                  <Field
                    label="豁免等级"
                    hint="勾选后该等级的用户不再产生新义务；等级里的「免 H&R」开关始终生效"
                  >
                    <div className="flex max-h-32 flex-wrap gap-x-3 gap-y-1 overflow-y-auto">
                      {classes.map((item) => {
                        const checked = draft.exempt_class_slugs.includes(item.slug);
                        return (
                          <label
                            key={item.slug}
                            className="flex items-center gap-1.5 text-xs text-fg-1"
                            title={item.exemptHr ? "该等级已在等级设置里勾了「免 H&R」" : undefined}
                          >
                            <input
               type="checkbox"
               className="size-3.5 "
               checked={checked}
               disabled={!canEditPolicy}
               onChange={(event) =>
                                updateDraft(key, {
                                  exempt_class_slugs: event.target.checked
                                    ? [...draft.exempt_class_slugs, item.slug]
                                    : draft.exempt_class_slugs.filter((slug) => slug !== item.slug),
                                })
                              }
                            />
                            {item.name}
                            {item.exemptHr && <span className="text-fg-2">(已免)</span>}
                          </label>
                        );
                      })}
                    </div>
                  </Field>

                  <Field
                    label="豁免用户 id"
                    htmlFor={`hnr-exempt-users-${key || "global"}`}
                    hint="填用户 id，多个用逗号分隔；留空表示不豁免个别用户"
                  >
                    <Input
                      id={`hnr-exempt-users-${key || "global"}`}
                      disabled={!canEditPolicy}
                      value={draft.exempt_user_ids}
                      placeholder="例如：3, 12"
                      onChange={(event) => updateDraft(key, { exempt_user_ids: event.target.value })}
                    />
                    {card.exemptUsers.length > 0 && (
                      <p className="text-xs leading-4 text-fg-2">
                        当前：
                        {card.exemptUsers
                          .map((item) => `${String(item.id)} ${item.username ?? "(已删除)"}`)
                          .join("、")}
                      </p>
                    )}
                  </Field>
                </div>
              </div>
            );
          })}

          {allowNew && !drafts[""] && (
            <div className="rounded-md border border-dashed border-line-strong bg-surface-1 p-4">
              <p className="mb-2 text-xs text-fg-2">
                {cards.length === 0
                  ? "还没有任何 H&R 策略，因此不会产生 H&R 记录。"
                  : "分区策略存在时，全局策略仍会作为其他分区的兜底。"}
              </p>
              <Button
                type="button"
                variant="default"
                disabled={policySaving !== null}
                onClick={() =>
                  setDrafts((previous) => ({
                    ...previous,
                    "": {
                      id: 0,
                      enabled: true,
                      include_rate: 100,
                      min_download: 0,
                      seed_seconds: 259_200,
                      deadline_days: 14,
                      requirement: "seed_time",
                      min_ratio: "1",
                      exempt_user_ids: "",
                      exempt_class_slugs: [],
                    },
                  }))
                }
              >
                + 添加全局策略
              </Button>
            </div>
          )}

          {canEditPolicy && sectionOptions.length > 0 && (
            <div className="rounded-md border border-dashed border-line-strong bg-surface-1 p-4">
              <p className="mb-2 text-xs text-fg-2">为以下分区单独配置（不配置则继承全局）：</p>
              <div className="flex flex-wrap gap-2">
                {sectionOptions.map((section) => (
                  <Button
                    key={section.slug}
                    type="button"
                    variant="ghost"
                    disabled={policySaving !== null}
                    onClick={() => {
                      setDrafts((previous) => ({
                        ...previous,
                        [section.slug]: {
                          id: 0,
                          enabled: true,
                          include_rate: drafts[""]?.include_rate ?? 100,
                          min_download: drafts[""]?.min_download ?? 0,
                          exempt_user_ids: "",
                          exempt_class_slugs: [],
                          seed_seconds: drafts[""]?.seed_seconds ?? 259_200,
                          deadline_days: drafts[""]?.deadline_days ?? 14,
                          requirement: drafts[""]?.requirement ?? "seed_time",
                          min_ratio: drafts[""]?.min_ratio ?? "1",
                        },
                      }));
                    }}
                  >
                    + {section.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Panel>

      <Panel
        title="H&R 义务"
        description={`共 ${String(total)} 条：考察中 ${String(counts.inspecting)}、未达标 ${String(counts.unreached)}、已达标 ${String(counts.reached)}、已豁免 ${String(counts.pardoned)}、已作废 ${String(counts.voided)}`}
        right={
          <Button type="button" variant="default" disabled={acting} onClick={() => void settle()}>
            立即结算
          </Button>
        }
      >
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto]">
            <Field label="状态" htmlFor="hnr-filter-status">
              <select
                id="hnr-filter-status"
                className="h-9 w-full rounded-sm border border-line bg-surface-0 px-2 text-sm text-fg-0 focus:border-accent focus:outline-none"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                {STATUS_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="用户名" htmlFor="hnr-filter-user" hint="精确匹配，区分大小写由后端统一小写处理">
              <Input
                id="hnr-filter-user"
                value={username}
                placeholder="留空表示不筛选"
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>

            <div className="flex items-end">
              <Button type="button" variant="default" disabled={loading} onClick={() => void reload()}>
                {loading ? "查询中…" : "查询"}
              </Button>
            </div>
          </div>

          {/* 理由栏常驻：单条豁免也要用它，不能只在勾选后才出现（否则单条按钮永远点不动）。 */}
          <div className="grid gap-2 rounded-md border border-line bg-surface-1 p-3">
            <Field
              label="豁免 / 撤销理由（必填，写入审计）"
              htmlFor="hnr-reason"
              hint="豁免与撤销共用这个理由，会写进审计；单条点行尾按钮，批量勾选后用右侧按钮"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="hnr-reason"
                  className="max-w-md"
                  value={reason}
                  placeholder="例如：资源被删，用户已申诉"
                  onChange={(event) => setReason(event.target.value)}
                />
                <Button
                  type="button"
                  disabled={acting || selectedActionable === 0}
                  onClick={() =>
                    void pardon(
                      items
                        .filter(
                          (item) =>
                            selected.has(item.id) &&
                            (item.status === "inspecting" || item.status === "unreached"),
                        )
                        .map((item) => item.id),
                    )
                  }
                >
                  {selectedActionable > 0 ? `豁免所选 ${String(selectedActionable)} 条` : "豁免所选"}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  disabled={acting || selectedPardoned === 0}
                  onClick={() =>
                    void revoke(
                      items
                        .filter((item) => selected.has(item.id) && item.status === "pardoned")
                        .map((item) => item.id),
                    )
                  }
                >
                  {selectedPardoned > 0 ? `撤销豁免 ${String(selectedPardoned)} 条` : "撤销豁免"}
                </Button>
                {selected.size > 0 && (
                  <Button type="button" variant="ghost" onClick={() => setSelected(new Set())}>
                    取消选择
                  </Button>
                )}
              </div>
            </Field>
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="没有匹配的 H&R 记录"
              description="换个筛选条件，或确认策略已启用（关闭策略不会产生新记录）。"
            />
          ) : (
            <DataTable minWidth="920px">
              <THead>
                <TR>
                  <TH className="w-10">
                    {selectable.length > 0 && (
                      <input
            type="checkbox"
            className="size-4 "
            aria-label="全选可豁免记录"
            checked={selected.size > 0 && selected.size === selectable.length}
                        onChange={toggleAll}
                      />
                    )}
                  </TH>
                  <TH>用户</TH>
                  <TH>种子</TH>
                  <TH>状态</TH>
                  <TH>进度</TH>
                  <TH>截止</TH>
                  <TH className="w-24">操作</TH>
                </TR>
              </THead>
              <TBody>
                {items.map((item) => {
                  const state = STATUS[item.status] ?? { label: item.status, tone: "default" as BadgeTone };
                  const canPardon = item.status === "inspecting" || item.status === "unreached";
                  const canRevoke = item.status === "pardoned";
                  const percent =
                    item.required_seconds <= 0
                      ? 100
                      : Math.min(100, Math.round((item.seeded_seconds / item.required_seconds) * 100));
                  return (
                    <TR key={item.id}>
                      <TD>
                        {(canPardon || canRevoke) && (
                          <input
              type="checkbox"
              className="size-4 "
              aria-label={`选择 ${item.username} 的 ${item.torrent_name}`}
              checked={selected.has(item.id)}
              onChange={() => toggle(item.id)}
                          />
                        )}
                      </TD>
                      <TD className="text-sm">{item.username}</TD>
                      <TD className="max-w-[280px] truncate text-sm" title={item.torrent_name}>
                        {item.torrent_name}
                        {item.section_slug && (
                          <span className="ml-1 text-xs text-fg-2">/{item.section_slug}</span>
                        )}
                      </TD>
                      <TD>
                        <Badge tone={state.tone}>{state.label}</Badge>
                        {item.pardon_reason && (
                          <div className="mt-1 text-2xs text-fg-2" title={item.pardon_reason}>
                            {item.pardoned_by_name ?? "站务"}：{item.pardon_reason}
                          </div>
                        )}
                      </TD>
                      <TD className="font-mono text-xs text-fg-2">
                        {formatDuration(item.seeded_seconds)} / {formatDuration(item.required_seconds)}
                        <span className="ml-1 text-fg-2">({String(percent)}%)</span>
                      </TD>
                      <TD className="text-xs text-fg-2">{formatDateTime(item.deadline_at)}</TD>
                      <TD>
                        {canRevoke ? (
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={acting}
                            title="撤销这条豁免，恢复应得状态（需填上方理由）"
                            onClick={() => void revoke([item.id])}
                          >
                            撤销
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={!canPardon || acting}
                            title={canPardon ? "豁免这一条（需填上方理由）" : "该状态无需豁免"}
                            onClick={() => void pardon([item.id])}
                          >
                            豁免
                          </Button>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </DataTable>
          )}

          {nextCursor !== null && (
            <div className="flex justify-center">
              <Button type="button" variant="default" disabled={loading} onClick={() => void reload(nextCursor)}>
                {loading ? "加载中…" : "加载更多"}
              </Button>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
