"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClaimState } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Button } from "./ui/button";
import { Notice } from "./notice";

/**
 * 种子详情页的「认领」按钮。
 *
 * 认领 = 承诺在有效期内把这个没人做种的种子保起来（做种够时长或上传够量）。
 * 站点关闭时后端会 403，这里不渲染按钮，避免点了才发现。
 */
export function ClaimButton({ torrentId, initial }: { torrentId: number; initial: ClaimState }) {
  const router = useRouter();
  const [state, setState] = useState<ClaimState>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function claim(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      await apiFetch<{ ok: true; id: number }>(`/api/v1/torrents/${String(torrentId)}/claim`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setState(await apiFetch<ClaimState>(`/api/v1/torrents/${String(torrentId)}/claim`));
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? (caught.fields?.[0]?.message ?? caught.message)
          : "认领失败，请稍后重试",
      );
    } finally {
      setPending(false);
    }
  }

  if (!state.enabled) return null;

  return (
    <div className="grid gap-2">
      {error && <Notice tone="warn">{error}</Notice>}
      {state.claim ? (
        <p className="text-xs text-fg-2">
          已认领 · 到期 {new Date(state.claim.expires_at).toLocaleDateString("zh-CN")}（在
          「我的 → 认领」里查看进度）
        </p>
      ) : (
        <Button
          type="button"
          variant="default"
          disabled={pending || state.reason !== null}
          title={state.reason ?? undefined}
          onClick={() => void claim()}
        >
          {pending ? "认领中…" : "认领补种"}
        </Button>
      )}
      {!state.claim && state.reason && <p className="text-2xs text-fg-2">{state.reason}</p>}
    </div>
  );
}
