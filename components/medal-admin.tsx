"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Medal, MedalPolicy, MedalPolicyResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { DataTable, TBody, TD, TH, THead, TR } from "./ui/data-table";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 站务 · 勋章管理。
 *
 * 三块：策略（总开关 + 佩戴上限）、勋章定义（增改）、发放/撤销。
 *
 * 发放与撤销是高频操作，所以做成一个表单同时支持两者，
 * 并且对「已持有」的重复发放明确提示为「续期」而不是静默新增。
 */
export function MedalAdmin({
  initialPolicy,
  initialMedals,
}: {
  initialPolicy: MedalPolicyResponse;
  initialMedals: Medal[];
}) {
  const router = useRouter();

  const [policy, setPolicy] = useState<MedalPolicy>(initialPolicy.policy);
  const [revision, setRevision] = useState(initialPolicy.revision);
  const [medals, setMedals] = useState<Medal[]>(initialMedals);

  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 新建表单
  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");
  const [newMultiplier, setNewMultiplier] = useState("1.1");
  const [newDays, setNewDays] = useState("0");
  const [newDescription, setNewDescription] = useState("");

  // 发放表单
  const [grantUser, setGrantUser] = useState("");
  const [grantSlug, setGrantSlug] = useState(initialMedals[0]?.slug ?? "");
  const [grantDays, setGrantDays] = useState("");
  const [grantNote, setGrantNote] = useState("");

  function updatePolicy(patch: Partial<MedalPolicy>) {
    setPolicy((previous) => ({ ...previous, ...patch }));
  }

  async function savePolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await apiFetch<MedalPolicyResponse>("/api/v1/staff/medal-policy", {
        method: "PUT",
        body: JSON.stringify({ ...policy, revision }),
      });
      setPolicy(saved.policy);
      setRevision(saved.revision);
      setNotice(
        saved.policy.enabled
          ? "已保存。勋章功能已开启，用户可佩戴并计入魔力加成。"
          : "已保存。勋章功能关闭，所有加成不生效。",
      );
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.code === "revision_conflict"
            ? "策略已被其他管理员修改，请刷新后重试。"
            : (caught.fields?.[0]?.message ?? caught.message)
          : "保存失败",
      );
    } finally {
      setPending(false);
    }
  }

  async function createMedal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("create");
    setError(null);
    setNotice(null);
    try {
      const result = await apiPost<{ medal: Medal }>("/api/v1/staff/medals", {
        slug: newSlug.trim(),
        name: newName.trim(),
        bonus_multiplier: Number(newMultiplier) || 1,
        duration_days: Number(newDays) || 0,
        ...(newDescription.trim() ? { description: newDescription.trim() } : {}),
      });
      setMedals((previous) => [...previous, result.medal]);
      setNewSlug("");
      setNewName("");
      setNewDescription("");
      setNotice(`已创建勋章「${result.medal.name}」。`);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError ? (caught.fields?.[0]?.message ?? caught.message) : "创建失败",
      );
    } finally {
      setBusy(null);
    }
  }

  async function toggleMedal(medal: Medal) {
    setBusy(`toggle-${medal.slug}`);
    setError(null);
    try {
      const result = await apiFetch<{ medal: Medal }>(
        `/api/v1/staff/medals/${encodeURIComponent(medal.slug)}`,
        { method: "PUT", body: JSON.stringify({ enabled: !medal.enabled }) },
      );
      setMedals((previous) =>
        previous.map((item) => (item.slug === medal.slug ? result.medal : item)),
      );
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "更新失败");
    } finally {
      setBusy(null);
    }
  }

  async function grant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("grant");
    setError(null);
    setNotice(null);
    try {
      const days = grantDays.trim() === "" ? undefined : Number(grantDays);
      const result = await apiPost<{ renewed: boolean }>("/api/v1/staff/medals/grant", {
        username: grantUser.trim(),
        medal_slug: grantSlug,
        ...(days !== undefined ? { duration_days: days } : {}),
        ...(grantNote.trim() ? { note: grantNote.trim() } : {}),
      });
      setNotice(
        result.renewed
          ? `已为「${grantUser.trim()}」续期勋章。`
          : `已向「${grantUser.trim()}」发放勋章。`,
      );
      setGrantUser("");
      setGrantNote("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? (caught.fields?.[0]?.message ?? caught.message) : "发放失败");
    } finally {
      setBusy(null);
    }
  }

  async function revoke() {
    if (!grantUser.trim()) {
      setError("请先填写用户名。");
      return;
    }
    setBusy("revoke");
    setError(null);
    setNotice(null);
    try {
      await apiPost("/api/v1/staff/medals/revoke", {
        username: grantUser.trim(),
        medal_slug: grantSlug,
      });
      setNotice(`已撤销「${grantUser.trim()}」的勋章。`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "撤销失败");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <form onSubmit={savePolicy} className="grid gap-4">
        <Panel
          title="勋章策略"
          right={
            <Badge tone={policy.enabled ? "ok" : "muted"}>
              {policy.enabled ? "已启用" : "已关闭"}
            </Badge>
          }
          description="关闭后所有勋章加成不生效，用户也无法佩戴；已发放记录保留"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="启用勋章" htmlFor="medal-enabled">
              <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
                <input
                  id="medal-enabled"
                  type="checkbox"
                  checked={policy.enabled}
                  onChange={(event) => updatePolicy({ enabled: event.target.checked })}
                />
                对用户开放勋章与加成
              </label>
            </Field>

            <Field label="最多同时佩戴" htmlFor="medal-max-wear" hint="1–20">
              <Input
                id="medal-max-wear"
                type="number"
                min={1}
                max={20}
                value={String(policy.max_wear)}
                onChange={(event) =>
                  updatePolicy({ max_wear: Math.min(20, Math.max(1, Number(event.target.value) || 1)) })
                }
              />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "保存中…" : "保存策略"}
            </Button>
            <span className="text-2xs text-fg-2">当前版本 revision {revision}</span>
          </div>
        </Panel>
      </form>

      <Panel
        title="勋章定义"
        description="加成按乘数相乘；有效期 0 表示永久"
        right={<Badge tone="default" mono>{`${String(medals.length)} 枚`}</Badge>}
        flush
      >
        {medals.length === 0 ? (
          <div className="p-4">
            <EmptyState title="还没有勋章" description="在下方创建第一枚勋章。" />
          </div>
        ) : (
          <DataTable minWidth="720px">
            <THead>
              <TH>勋章</TH>
              <TH>标识</TH>
              <TH className="text-right">加成</TH>
              <TH className="text-right">有效期</TH>
              <TH>状态</TH>
              <TH className="text-right">操作</TH>
            </THead>
            <TBody>
              {medals.map((medal) => (
                <TR key={medal.slug}>
                  <TD className="font-medium">{medal.name}</TD>
                  <TD className="font-mono text-2xs text-fg-2">{medal.slug}</TD>
                  <TD className="text-right font-mono text-xs">
                    {medal.bonus_multiplier > 1 ? `×${medal.bonus_multiplier.toFixed(2)}` : "—"}
                  </TD>
                  <TD className="text-right text-xs">
                    {medal.duration_days === 0 ? "永久" : `${String(medal.duration_days)} 天`}
                  </TD>
                  <TD>
                    <Badge tone={medal.enabled ? "ok" : "muted"}>
                      {medal.enabled ? "启用" : "停用"}
                    </Badge>
                  </TD>
                  <TD className="text-right">
                    <button
                      type="button"
                      disabled={busy === `toggle-${medal.slug}`}
                      onClick={() => void toggleMedal(medal)}
                      className="text-2xs text-accent hover:underline disabled:opacity-50"
                    >
                      {medal.enabled ? "停用" : "启用"}
                    </button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </DataTable>
        )}
      </Panel>

      <Panel title="发放 / 撤销" description="对已持有的勋章再次发放会按续期处理，不会重复持有">
        <form onSubmit={grant} className="grid gap-3 sm:grid-cols-2">
          <Field label="用户名" htmlFor="medal-grant-user" required>
            <Input
              id="medal-grant-user"
              value={grantUser}
              onChange={(event) => setGrantUser(event.target.value)}
              placeholder="例如 axue"
              required
            />
          </Field>

          <Field label="勋章" htmlFor="medal-grant-slug">
            <select
              id="medal-grant-slug"
              value={grantSlug}
              onChange={(event) => setGrantSlug(event.target.value)}
              className="h-10 w-full cursor-pointer rounded-sm border border-line bg-surface-0 px-3 text-sm text-fg-0 md:h-(--control-h-md)"
            >
              {medals.map((medal) => (
                <option key={medal.slug} value={medal.slug}>
                  {medal.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="有效期（天）" htmlFor="medal-grant-days" hint="留空用勋章默认值；0 表示永久">
            <Input
              id="medal-grant-days"
              type="number"
              min={0}
              value={grantDays}
              onChange={(event) => setGrantDays(event.target.value)}
              placeholder="留空"
            />
          </Field>

          <Field label="备注" htmlFor="medal-grant-note" hint="写入审计">
            <Input
              id="medal-grant-note"
              value={grantNote}
              onChange={(event) => setGrantNote(event.target.value)}
              placeholder="例如 活动奖励"
            />
          </Field>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button type="submit" variant="primary" disabled={busy === "grant" || medals.length === 0}>
              {busy === "grant" ? "发放中…" : "发放勋章"}
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={busy === "revoke" || medals.length === 0}
              onClick={() => void revoke()}
            >
              {busy === "revoke" ? "撤销中…" : "撤销勋章"}
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title="新建勋章" description="标识创建后不可修改">
        <form onSubmit={createMedal} className="grid gap-3 sm:grid-cols-2">
          <Field label="标识（slug）" htmlFor="medal-new-slug" required hint="小写字母/数字/连字符">
            <Input
              id="medal-new-slug"
              value={newSlug}
              onChange={(event) =>
                setNewSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
              placeholder="例如 veteran"
              required
            />
          </Field>

          <Field label="名称" htmlFor="medal-new-name" required>
            <Input
              id="medal-new-name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="例如 老将"
              required
            />
          </Field>

          <Field label="魔力加成乘数" htmlFor="medal-new-multiplier" hint="1 表示无加成；1.1 即 +10%">
            <Input
              id="medal-new-multiplier"
              type="number"
              min={1}
              max={10}
              step="0.05"
              value={newMultiplier}
              onChange={(event) => setNewMultiplier(event.target.value)}
            />
          </Field>

          <Field label="有效期（天）" htmlFor="medal-new-days" hint="0 表示永久">
            <Input
              id="medal-new-days"
              type="number"
              min={0}
              value={newDays}
              onChange={(event) => setNewDays(event.target.value)}
            />
          </Field>

          <Field label="说明" htmlFor="medal-new-description" className="sm:col-span-2">
            <Textarea
              id="medal-new-description"
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder="展示在用户勋章卡片上"
            />
          </Field>

          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" disabled={busy === "create"}>
              {busy === "create" ? "创建中…" : "创建勋章"}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
