"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import type { FavoriteState } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { Button } from "./ui/button";

/**
 * 收藏按钮。
 *
 * 未登录时点击跳登录页（由外层传入 `loginHref`），不静默失败。
 * 收藏数是公开数字，登录与未登录都能看到。
 */
export function FavoriteButton({
  torrentId,
  initial,
  loggedIn,
}: {
  torrentId: number;
  initial: FavoriteState;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loggedIn) {
    return (
      <a
        href={`/login?next=${encodeURIComponent(`/t/${String(torrentId)}`)}`}
        className="inline-flex h-10 items-center gap-2 rounded-sm border border-line bg-surface-1 px-3 text-sm text-fg-1 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-0"
        title="登录后可收藏"
      >
        <Star className="size-4" />
        收藏{state.count > 0 && <span className="font-mono text-xs text-fg-2">{state.count}</span>}
      </a>
    );
  }

  async function toggle() {
    setPending(true);
    setError(null);
    try {
      const next = await apiFetch<FavoriteState>(
        `/api/v1/torrents/${String(torrentId)}/favorite`,
        { method: "PUT", body: JSON.stringify({ favorited: !state.favorited }) },
      );
      setState(next);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "操作失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-1">
      <Button
        variant="default"
        className={cn(
          "h-10 gap-2",
          state.favorited && "border-accent/50 bg-accent/10 text-accent",
        )}
        disabled={pending}
        onClick={() => void toggle()}
        title={state.favorited ? "取消收藏" : "加入收藏"}
      >
        <Star className={cn("size-4", state.favorited && "fill-current")} />
        {pending ? "处理中…" : state.favorited ? "已收藏" : "收藏"}
        {state.count > 0 && <span className="font-mono text-xs opacity-70">{state.count}</span>}
      </Button>
      {error && <p className="text-2xs text-danger">{error}</p>}
    </div>
  );
}
