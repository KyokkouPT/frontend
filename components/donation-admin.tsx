"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  PaymentPolicy,
  PaymentPolicyResponse,
  StaffDonationItem,
  StaffDonationListResponse,
} from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { DataTable, TBody, TD, TH, THead, TR } from "./ui/data-table";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const STATUS_LABEL: Record<string, string> = {
  pending: "待确认",
  paid: "已付款",
  failed: "失败",
  refunded: "已退款",
  cancelled: "已取消",
};

const STATUS_TONE: Record<string, "warn" | "ok" | "danger" | "muted"> = {
  pending: "warn",
  paid: "ok",
  failed: "danger",
  refunded: "muted",
  cancelled: "muted",
};

const PROVIDER_LABEL: Record<string, string> = {
  manual: "人工记账",
};

/**
 * 站务 · 捐赠记账。
 *
 * 当前没有接入真实支付网关：`gateway.configured === false` 时页面顶部
 * 明确说明"人工记账"，不把空接口包装成"在线支付"。
 *
 * 三块：策略（开关/币种/金额范围/自动授予）、记录列表、单条操作。
 */
export function DonationAdmin({
  initial,
  initialPolicy,
}: {
  initial: StaffDonationListResponse;
  initialPolicy: PaymentPolicyResponse;
}) {
  const router = useRouter();

  const [policy, setPolicy] = useState<PaymentPolicy>(initialPolicy.policy);
  const [revision, setRevision] = useState(initialPolicy.revision);
  const [items, setItems] = useState<StaffDonationItem[]>(initial.items);
  const [statusFilter, setStatusFilter] = useState("");

  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 标记已付表单
  const [paying, setPaying] = useState<number | null>(null);
  const [payRef, setPayRef] = useState("");
  const [payMethod, setPayMethod] = useState("");
  const [payGrant, setPayGrant] = useState(false);

  const gateway = initial.gateway;

  function updatePolicy(patch: Partial<PaymentPolicy>) {
    setPolicy((previous) => ({ ...previous, ...patch }));
  }

  async function reload() {
    const [list, settings] = await Promise.all([
      apiFetch<StaffDonationListResponse>(
        `/api/v1/staff/donations${statusFilter ? `?status=${statusFilter}` : ""}`,
      ),
      apiFetch<PaymentPolicyResponse>("/api/v1/staff/payment-settings"),
    ]);
    setItems(list.items);
    setPolicy(settings.policy);
    setRevision(settings.revision);
  }

  async function applyFilter(next: string) {
    setStatusFilter(next);
    setBusy("filter");
    setError(null);
    try {
      const list = await apiFetch<StaffDonationListResponse>(
        `/api/v1/staff/donations${next ? `?status=${next}` : ""}`,
      );
      setItems(list.items);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "加载失败");
    } finally {
      setBusy(null);
    }
  }

  async function savePolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await apiFetch<PaymentPolicyResponse>("/api/v1/staff/payment-settings", {
        method: "PUT",
        body: JSON.stringify({ ...policy, revision }),
      });
      setPolicy(saved.policy);
      setRevision(saved.revision);
      setNotice(saved.policy.enabled ? "已保存。捐赠入口已开启。" : "已保存。捐赠入口已关闭。");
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

  async function markPaid(id: number) {
    setBusy(`pay-${String(id)}`);
    setError(null);
    setNotice(null);
    try {
      const result = await apiPost<{ duplicate: boolean; donor_granted: boolean }>(
        `/api/v1/staff/donations/${String(id)}/mark-paid`,
        {
          ...(payRef.trim() ? { provider_ref: payRef.trim() } : {}),
          ...(payMethod.trim() ? { method: payMethod.trim() } : {}),
          grant_donor: payGrant,
        },
      );
      setNotice(
        result.duplicate
          ? "该记录已是已付款状态，未重复入账。"
          : result.donor_granted
            ? "已确认收款，并已授予捐赠者权益。"
            : "已确认收款。捐赠者权益可稍后单独授予。",
      );
      setPaying(null);
      setPayRef("");
      setPayMethod("");
      setPayGrant(false);
      await reload();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? (caught.fields?.[0]?.message ?? caught.message) : "操作失败");
    } finally {
      setBusy(null);
    }
  }

  async function act(id: number, action: "cancel" | "grant-donor" | "revoke-donor") {
    setBusy(`${action}-${String(id)}`);
    setError(null);
    setNotice(null);
    try {
      await apiPost(`/api/v1/staff/donations/${String(id)}/${action}`, {});
      setNotice(
        action === "cancel"
          ? "已取消该捐赠记录。"
          : action === "grant-donor"
            ? "已授予捐赠者权益。"
            : "已回收捐赠者权益。",
      );
      await reload();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "操作失败");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="支付网关状态"
        right={
          <Badge tone={gateway.configured ? "ok" : "warn"}>
            {gateway.configured ? "已接入" : "未接入"}
          </Badge>
        }
        description="本项目不内置真实网关；未接入时全部为人工记账"
      >
        <p className="text-sm text-fg-1">{gateway.message}</p>
        <p className="mt-2 text-2xs leading-relaxed text-fg-2">
          当前渠道：{PROVIDER_LABEL[gateway.provider] ?? gateway.provider}。
          未接入网关时，用户提交的捐赠意向会停留在「待确认」，由运营线下收款后在本页确认；
          支付回调地址 <code className="rounded-sm bg-surface-2 px-1">/api/v1/payments/webhook</code>
          {" "}在未接入时返回 501，不会假装成功。
        </p>
      </Panel>

      <form onSubmit={savePolicy} className="grid gap-4">
        <Panel
          title="捐赠策略"
          right={
            <Badge tone={policy.enabled ? "ok" : "muted"}>
              {policy.enabled ? "已开启" : "已关闭"}
            </Badge>
          }
          description="关闭后用户无法创建捐赠意向；已有记录保留"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="启用捐赠" htmlFor="donation-enabled">
              <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
                <input
                  id="donation-enabled"
                  type="checkbox"
                  checked={policy.enabled}
                  onChange={(event) => updatePolicy({ enabled: event.target.checked })}
                />
                对用户开放捐赠
              </label>
            </Field>

            <Field label="币种" htmlFor="donation-currency" hint="如 CNY、USD、JPY">
              <Input
                id="donation-currency"
                value={policy.currency}
                maxLength={8}
                onChange={(event) => updatePolicy({ currency: event.target.value.toUpperCase() })}
              />
            </Field>

            <Field
              label="小数位数"
              htmlFor="donation-scale"
              hint="CNY=2、JPY=0、KWD=3；金额按最小单位整数存储"
            >
              <Input
                id="donation-scale"
                type="number"
                min={0}
                max={4}
                value={String(policy.amount_scale)}
                onChange={(event) =>
                  updatePolicy({ amount_scale: Math.min(4, Math.max(0, Number(event.target.value) || 0)) })
                }
              />
            </Field>

            <Field label="允许的渠道" htmlFor="donation-provider" hint="manual 表示纯人工记账">
              <Input
                id="donation-provider"
                value={policy.provider}
                maxLength={32}
                onChange={(event) => updatePolicy({ provider: event.target.value })}
              />
            </Field>

            <Field label="最小金额（最小单位）" htmlFor="donation-min" hint={`当前币种 ${String(policy.amount_scale)} 位小数`}>
              <Input
                id="donation-min"
                type="number"
                min={0}
                value={String(policy.min_amount_minor)}
                onChange={(event) =>
                  updatePolicy({ min_amount_minor: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>

            <Field label="最大金额（最小单位）" htmlFor="donation-max">
              <Input
                id="donation-max"
                type="number"
                min={0}
                value={String(policy.max_amount_minor)}
                onChange={(event) =>
                  updatePolicy({ max_amount_minor: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>

            <Field
              label="自动授予捐赠者权益"
              htmlFor="donation-auto-grant"
              hint="关闭时需人工在记录里单独授予；退款后更容易回收"
            >
              <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
                <input
                  id="donation-auto-grant"
                  type="checkbox"
                  checked={policy.auto_grant_donor}
                  onChange={(event) => updatePolicy({ auto_grant_donor: event.target.checked })}
                />
                确认收款后自动授予
              </label>
            </Field>

            <Field label="权益时长（天）" htmlFor="donation-grant-days" hint="0 表示永久">
              <Input
                id="donation-grant-days"
                type="number"
                min={0}
                max={36500}
                value={String(policy.donor_grant_days)}
                onChange={(event) =>
                  updatePolicy({ donor_grant_days: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>

            <Field label="捐赠说明" htmlFor="donation-note" className="sm:col-span-2" hint="展示给用户，支持 Markdown">
              <Textarea
                id="donation-note"
                value={policy.public_note}
                onChange={(event) => updatePolicy({ public_note: event.target.value })}
                placeholder="例如：捐赠用于服务器与带宽开销，感谢支持。"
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
        title="捐赠记录"
        description={`共 ${String(initial.total)} 条，其中待确认 ${String(initial.pending_count)} 条`}
        right={
          <Select
            aria-label="按状态筛选"
            value={statusFilter}
            disabled={busy === "filter"}
            onChange={(event) => void applyFilter(event.target.value)}
            className="h-8 w-auto text-xs"
          >
            <option value="">全部状态</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        }
        flush
      >
        {items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="没有捐赠记录"
              description={statusFilter ? "当前筛选下没有记录。" : "用户提交捐赠意向后会出现在这里。"}
            />
          </div>
        ) : (
          <DataTable minWidth="960px">
            <THead>
              <TH>用户</TH>
              <TH className="text-right">金额</TH>
              <TH>状态</TH>
              <TH>渠道 / 单号</TH>
              <TH>权益</TH>
              <TH>时间</TH>
              <TH className="text-right">操作</TH>
            </THead>
            <TBody>
              {items.map((item) => (
                <TR key={item.id}>
                  <TD className="font-medium">
                    {item.username}
                    {item.note && (
                      <p className="mt-0.5 max-w-[220px] truncate text-2xs text-fg-2" title={item.note}>
                        {item.note}
                      </p>
                    )}
                  </TD>
                  <TD className="text-right font-mono text-xs whitespace-nowrap">
                    {item.amount_display} {item.currency}
                  </TD>
                  <TD>
                    <Badge tone={STATUS_TONE[item.status] ?? "muted"}>
                      {STATUS_LABEL[item.status] ?? item.status}
                    </Badge>
                  </TD>
                  <TD className="text-2xs text-fg-2">
                    {item.method ?? PROVIDER_LABEL[item.provider] ?? item.provider}
                    {item.provider_ref && (
                      <p className="mt-0.5 font-mono break-all">{item.provider_ref}</p>
                    )}
                  </TD>
                  <TD className="text-2xs">
                    {item.donor_granted_at === null ? (
                      <span className="text-fg-2">未授予</span>
                    ) : (
                      <span className="text-ok">
                        {item.donor_expires_at === null
                          ? "永久"
                          : `至 ${formatDate(item.donor_expires_at)}`}
                      </span>
                    )}
                  </TD>
                  <TD className="whitespace-nowrap text-2xs text-fg-2">
                    {formatRelativeTime(item.created_at)}
                  </TD>
                  <TD className="text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {item.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaying(paying === item.id ? null : item.id);
                            setPayGrant(policy.auto_grant_donor);
                          }}
                          className="text-2xs text-accent hover:underline"
                        >
                          确认收款
                        </button>
                      )}
                      {item.status !== "pending" && item.status !== "paid" && (
                        <span className="text-2xs text-fg-2">—</span>
                      )}
                      {item.status === "paid" && (
                        <>
                          {item.donor_granted_at === null ? (
                            <button
                              type="button"
                              disabled={busy === `grant-donor-${String(item.id)}`}
                              onClick={() => void act(item.id, "grant-donor")}
                              className="text-2xs text-accent hover:underline disabled:opacity-50"
                            >
                              授予权益
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy === `revoke-donor-${String(item.id)}`}
                              onClick={() => void act(item.id, "revoke-donor")}
                              className="text-2xs text-danger hover:underline disabled:opacity-50"
                            >
                              回收权益
                            </button>
                          )}
                        </>
                      )}
                      {item.status === "pending" && (
                        <button
                          type="button"
                          disabled={busy === `cancel-${String(item.id)}`}
                          onClick={() => void act(item.id, "cancel")}
                          className="text-2xs text-fg-2 hover:text-danger disabled:opacity-50"
                        >
                          取消
                        </button>
                      )}
                    </div>

                    {paying === item.id && (
                      <div className="mt-2 grid min-w-[240px] gap-2 rounded-sm border border-line bg-surface-1 p-2 text-left">
                        <Field label="外部单号" htmlFor={`pay-ref-${String(item.id)}`} hint="可留空">
                          <Input
                            id={`pay-ref-${String(item.id)}`}
                            value={payRef}
                            onChange={(event) => setPayRef(event.target.value)}
                            placeholder="如支付宝流水号"
                          />
                        </Field>
                        <Field label="支付方式" htmlFor={`pay-method-${String(item.id)}`}>
                          <Input
                            id={`pay-method-${String(item.id)}`}
                            value={payMethod}
                            onChange={(event) => setPayMethod(event.target.value)}
                            placeholder="如 支付宝 / 银行转账"
                          />
                        </Field>
                        <label className="flex items-center gap-2 text-2xs text-fg-1">
                          <input
                            type="checkbox"
                            checked={payGrant}
                            onChange={(event) => setPayGrant(event.target.checked)}
                          />
                          同时授予捐赠者权益
                        </label>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="primary"
                            className="h-8 text-xs"
                            disabled={busy === `pay-${String(item.id)}`}
                            onClick={() => void markPaid(item.id)}
                          >
                            {busy === `pay-${String(item.id)}` ? "处理中…" : "确认"}
                          </Button>
                          <button
                            type="button"
                            onClick={() => setPaying(null)}
                            className="text-2xs text-fg-2 hover:text-fg-0"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </DataTable>
        )}
      </Panel>
    </div>
  );
}
