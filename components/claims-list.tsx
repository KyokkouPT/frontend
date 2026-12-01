"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ClaimItem, ClaimsResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatBytes, formatDateTime, formatDuration } from "@/lib/format";
import { Badge, type BadgeTone } from "./ui/badge";
import { Button, buttonStyles } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { DataTable, TBody, TD, TH, THead, TR } from "./ui/data-table";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const STATUS: Record<ClaimItem["status"], { label: string; tone: BadgeTone }> = {
  active: { label: "进行中", tone: "accent" },
  reached: { label: "已达标", tone: "ok" },
  unreached: { label: "未达标", tone: "danger" },
  given_up: { label: "已放弃", tone: "muted" },
  removed: { label: "已移除", tone: "muted" },
};

function percent(used: number, required: number): number {
  if (required <= 0) return 100;
  return Math.min(100, Math.round((used / required) * 100));
}

/** 我的认领列表：进度条 + 放弃按钮（放弃会扣费，先提示）。 */
export function ClaimsList({ initial }: { initial: ClaimsResponse }) {
  const router = useRouter();
  const [data, setData] = useState<ClaimsResponse>(initial);
  const [pending, setPending] = useState<string | null>(null);
  /** 待放弃的认领：放弃可能扣魔力值，属于不可逆操作 */
  const [pendingGiveUp, setPendingGiveUp] = useState<ClaimItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reload(): Promise<void> {
    setData(await apiFetch<ClaimsResponse>("/api/v1/me/claims"));
  }

  async function giveUp(item: ClaimItem): Promise<void> {
    setPending(`giveup-${String(item.id)}`);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ ok: true; deducted: number }>(
        `/api/v1/me/claims/${String(item.id)}`,
        { method: "DELETE", body: JSON.stringify({}) },
      );
      await reload();
      setNotice(result.deducted > 0 ? `已放弃，扣除 ${String(result.deducted)} 魔力值` : "已放弃");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? (caught.fields?.[0]?.message ?? caught.message)
          : "操作失败，请稍后重试",
      );
    } finally {
      setPending(null);
    }
  }

  const active = data.items.filter((item) => item.status === "active").length;

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title={active > 0 ? `认领（${String(active)} 个进行中）` : "认领"}
        description="进度按认领后的增量计算；达标或放弃后归档"
        flush
      >
        {data.items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="还没有认领"
              description="在种子详情页对无人做种的种子点「认领补种」。"
              actions={
                <Link href="/browse" className={buttonStyles({ variant: "primary", size: "sm" })}>
                  去找无人做种的种子
                </Link>
              }
            />
          </div>
        ) : (
          <DataTable minWidth="880px">
            <THead>
              <TR>
                <TH>种子</TH>
                <TH>状态</TH>
                <TH>做种进度</TH>
                <TH>上传进度</TH>
                <TH>到期</TH>
                <TH className="w-24">操作</TH>
              </TR>
            </THead>
            <TBody>
              {data.items.map((item) => {
                const status = STATUS[item.status];
                const seedPct = percent(item.progress.seeded_seconds, item.progress.required_seconds);
                const upPct = percent(item.progress.uploaded_bytes, item.progress.required_bytes);
                return (
                  <TR key={item.id}>
                    <TD>
                      <Link
                        href={`/t/${String(item.torrent_id)}`}
                        className="text-fg-0 underline decoration-dotted hover:text-accent"
                      >
                        {item.torrent_name}
                      </Link>
                      <div className="text-2xs text-fg-2">{formatBytes(item.torrent_size)}</div>
                    </TD>
                    <TD>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </TD>
                    <TD className="font-mono text-xs text-fg-1">
                      {formatDuration(item.progress.seeded_seconds)} /{" "}
                      {formatDuration(item.progress.required_seconds)}
                      <span className="ml-1 text-fg-2">({String(seedPct)}%)</span>
                    </TD>
                    <TD className="font-mono text-xs text-fg-1">
                      {formatBytes(item.progress.uploaded_bytes)} /{" "}
                      {formatBytes(item.progress.required_bytes)}
                      <span className="ml-1 text-fg-2">({String(upPct)}%)</span>
                    </TD>
                    <TD className="text-xs text-fg-2">
                      {item.resolved_at !== null ? formatDateTime(item.resolved_at) : formatDateTime(item.expires_at)}
                    </TD>
                    <TD>
                      {item.status === "active" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={pending !== null}
                          onClick={() => setPendingGiveUp(item)}
                        >
                          放弃
                        </Button>
                      ) : (
                        <span className="text-2xs text-fg-2">—</span>
                      )}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </DataTable>
        )}
      </Panel>

      <ConfirmDialog
        open={pendingGiveUp !== null}
        onOpenChange={(next) => {
          if (!next) setPendingGiveUp(null);
        }}
        title="放弃这次认领？"
        description={
          data.policy.give_up_deduct > 0
            ? `放弃会扣除 ${String(data.policy.give_up_deduct)} 魔力值（已达标则不扣）。认领名额释放后，其他用户可能立即占用。`
            : "放弃后认领名额立即释放，其他用户可能占用。"
        }
        confirmLabel="放弃认领"
        pending={pending !== null}
        onConfirm={() => {
          if (pendingGiveUp) void giveUp(pendingGiveUp);
        }}
      />
    </div>
  );
}
