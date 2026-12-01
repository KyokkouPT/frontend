"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ShieldBan, X } from "lucide-react";
import type { FriendsResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button, buttonStyles } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 好友与黑名单。
 *
 * 三个列表分开显示（好友 / 收到 / 发出），因为可执行的动作不同：
 * 收到的能接受或拒绝，发出的只能取消。
 */
export function FriendsPanel({ initial }: { initial: FriendsResponse }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reload() {
    setData(await apiFetch<FriendsResponse>("/api/v1/me/friends"));
    router.refresh();
  }

  async function act(
    name: string,
    kind: "accept" | "remove" | "unblock",
    label: string,
  ) {
    setBusy(`${kind}-${name}`);
    setError(null);
    setNotice(null);
    try {
      if (kind === "accept") {
        await apiPost(`/api/v1/users/${encodeURIComponent(name)}/friendship/accept`, {});
      } else if (kind === "remove") {
        await apiFetch(`/api/v1/users/${encodeURIComponent(name)}/friendship`, { method: "DELETE" });
      } else {
        await apiFetch(`/api/v1/users/${encodeURIComponent(name)}/block`, { method: "DELETE" });
      }
      setNotice(`${label}：${name}`);
      await reload();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : `${label}失败，请稍后重试`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel
        title="收到的好友申请"
        right={<Badge tone={data.incoming.length > 0 ? "accent" : "muted"}>{`${String(data.incoming.length)} 条`}</Badge>}
        description="对方发出、等你确认"
        flush
      >
        {data.incoming.length === 0 ? (
          <p className="p-4 text-sm text-fg-2">没有待处理的申请。</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.incoming.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <Link href={`/u/${encodeURIComponent(entry.name)}`} className="text-sm font-medium hover:text-accent">
                  {entry.name}
                </Link>
                <Badge tone="outline">{entry.class.name}</Badge>
                <span className="text-2xs text-fg-2">{formatDate(entry.created_at)}</span>
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    variant="primary"
                    className="h-8 text-xs"
                    disabled={busy === `accept-${entry.name}`}
                    onClick={() => void act(entry.name, "accept", "已接受")}
                  >
                    <Check className="size-3.5" />
                    接受
                  </Button>
                  <button
                    type="button"
                    disabled={busy === `remove-${entry.name}`}
                    onClick={() => void act(entry.name, "remove", "已拒绝")}
                    className="text-xs text-fg-2 hover:text-danger disabled:opacity-50"
                  >
                    拒绝
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="我的好友"
        right={<Badge tone="muted">{`${String(data.friends.length)} 人`}</Badge>}
        flush
      >
        {data.friends.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="还没有好友"
              description="在用户主页点「加好友」，对方确认后就会出现在这里。"
              actions={
                <Link href="/top" className={buttonStyles({ variant: "primary", size: "sm" })}>
                  去排行榜找用户
                </Link>
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {data.friends.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <Link href={`/u/${encodeURIComponent(entry.name)}`} className="text-sm font-medium hover:text-accent">
                  {entry.name}
                </Link>
                <Badge tone="outline">{entry.class.name}</Badge>
                {entry.accepted_at !== null && (
                  <span className="text-2xs text-fg-2">成为好友 {formatDate(entry.accepted_at)}</span>
                )}
                <button
                  type="button"
                  disabled={busy === `remove-${entry.name}`}
                  onClick={() => void act(entry.name, "remove", "已解除好友")}
                  className="ml-auto text-xs text-fg-2 hover:text-danger disabled:opacity-50"
                >
                  解除
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="发出的申请"
        right={<Badge tone="muted">{`${String(data.outgoing.length)} 条`}</Badge>}
        description="等待对方确认；可以取消"
        flush
      >
        {data.outgoing.length === 0 ? (
          <p className="p-4 text-sm text-fg-2">没有待确认的申请。</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.outgoing.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <Link href={`/u/${encodeURIComponent(entry.name)}`} className="text-sm font-medium hover:text-accent">
                  {entry.name}
                </Link>
                <span className="text-2xs text-fg-2">{formatDate(entry.created_at)}</span>
                <button
                  type="button"
                  disabled={busy === `remove-${entry.name}`}
                  onClick={() => void act(entry.name, "remove", "已取消申请")}
                  className="ml-auto inline-flex items-center gap-1 text-xs text-fg-2 hover:text-danger disabled:opacity-50"
                >
                  <X className="size-3.5" />
                  取消
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="黑名单"
        right={<Badge tone={data.blocked.length > 0 ? "warn" : "muted"}>{`${String(data.blocked.length)} 人`}</Badge>}
        description="被屏蔽者看不到你的主页，你们也不能互相加好友"
        flush
      >
        {data.blocked.length === 0 ? (
          <p className="p-4 text-sm text-fg-2">黑名单为空。</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.blocked.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <ShieldBan className="size-4 text-fg-2" />
                <span className="text-sm font-medium">{entry.name}</span>
                <span className="text-2xs text-fg-2">{formatDate(entry.blocked_at)}</span>
                <button
                  type="button"
                  disabled={busy === `unblock-${entry.name}`}
                  onClick={() => void act(entry.name, "unblock", "已解除屏蔽")}
                  className="ml-auto text-xs text-accent hover:underline disabled:opacity-50"
                >
                  解除屏蔽
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
