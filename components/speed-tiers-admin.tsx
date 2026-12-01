"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SpeedTier, SpeedTiersResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { ConfirmDialog } from "./ui/confirm-dialog";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 速度档字典维护。
 *
 * 这两组只是**下拉选项**：用户自己申报带宽，站内展示用。
 * 不做限速 —— Tracker 没有这个能力，UI 上也要说清楚，避免误解。
 */
export function SpeedTiersAdmin({ initial }: { initial: SpeedTiersResponse }) {
  const router = useRouter();
  const [items, setItems] = useState<SpeedTier[]>(initial.items);
  const [kind, setKind] = useState<"upload" | "download">("upload");
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState("100");
  const [pending, setPending] = useState<string | null>(null);
  /** 待删除的档位：删除会连带把已申报用户的申报状态清掉 */
  const [pendingDelete, setPendingDelete] = useState<SpeedTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reload(): Promise<void> {
    const data = await apiFetch<SpeedTiersResponse>("/api/v1/staff/speed-tiers");
    setItems(data.items);
  }

  async function create(): Promise<void> {
    setPending("create");
    setError(null);
    setNotice(null);
    try {
      await apiPost<{ ok: true; id: number }>("/api/v1/staff/speed-tiers", {
        kind,
        name: name.trim(),
        sort_order: Number(sortOrder) || 100,
        enabled: true,
      });
      setName("");
      await reload();
      setNotice("已添加");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "添加失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function toggle(tier: SpeedTier): Promise<void> {
    setPending(`toggle-${String(tier.id)}`);
    setError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/staff/speed-tiers/${String(tier.id)}`, {
        method: "PUT",
        body: JSON.stringify({ enabled: !tier.enabled }),
      });
      await reload();
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "更新失败"));
    } finally {
      setPending(null);
    }
  }

  async function remove(tier: SpeedTier): Promise<void> {
    setPending(`delete-${String(tier.id)}`);
    setError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/staff/speed-tiers/${String(tier.id)}`, {
        method: "DELETE",
        body: JSON.stringify({}),
      });
      await reload();
      setNotice("已删除");
      setPendingDelete(null);
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "删除失败"));
    } finally {
      setPending(null);
    }
  }

  const grouped = (targetKind: "upload" | "download") =>
    items.filter((tier) => tier.kind === targetKind);

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="新增档位"
        description="这些只是用户设置里的下拉选项，用于展示与统计，不构成限速"
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="类型" htmlFor="tier-kind">
            <Select
              id="tier-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as "upload" | "download")}
            >
              <option value="upload">上传带宽</option>
              <option value="download">下载带宽</option>
            </Select>
          </Field>
          <Field label="名称" htmlFor="tier-name" required>
            <Input
              id="tier-name"
              value={name}
              placeholder="例如 100 Mbps – 1 Gbps"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="排序" htmlFor="tier-order" hint="数字小的排前面">
            <Input
              id="tier-order"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            />
          </Field>
          <div className="flex items-end">
            <Button
              type="button"
              variant="primary"
              disabled={pending !== null || name.trim() === ""}
              onClick={() => void create()}
            >
              {pending === "create" ? "添加中…" : "添加"}
            </Button>
          </div>
        </div>
      </Panel>

      {(
        [
          ["upload", "上传带宽档位"],
          ["download", "下载带宽档位"],
        ] as const
      ).map(([targetKind, title]) => (
        <Panel key={targetKind} title={title} flush>
          {grouped(targetKind).length === 0 ? (
            <div className="p-4">
              <EmptyState title="还没有档位" description="加几个常见带宽档位，用户设置里就能选了。" />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {grouped(targetKind).map((tier) => (
                <li key={tier.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                  <span className="text-sm">{tier.name}</span>
                  <span className="text-2xs text-fg-2">#{tier.sort_order}</span>
                  {!tier.enabled && <Badge tone="muted">已停用</Badge>}
                  <span className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      className="text-2xs text-accent hover:underline"
                      disabled={pending !== null}
                      onClick={() => void toggle(tier)}
                    >
                      {tier.enabled ? "停用" : "启用"}
                    </button>
                    <button
                      type="button"
                      className="text-2xs text-danger/80 hover:text-danger"
                      disabled={pending !== null}
                      onClick={() => setPendingDelete(tier)}
                    >
                      删除
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ))}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title={pendingDelete ? `删除档位「${pendingDelete.name}」？` : "删除档位"}
        description="已申报该档位的用户会被置为「未申报」，需要重新申报。已产生的流量记录不受影响。"
        confirmLabel="删除档位"
        pending={pending !== null}
        onConfirm={() => {
          if (pendingDelete) void remove(pendingDelete);
        }}
      />
    </div>
  );
}
