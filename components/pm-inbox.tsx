"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PmThread, PmThreadsResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatRelativeTime } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { ConfirmDialog } from "./ui/confirm-dialog";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 私信收件箱。
 *
 * 顶部是写信框（从用户主页点「发私信」会把收件人带过来），
 * 下面是会话列表；删除是单向隐藏，不影响对方。
 */
export function PmInbox({ initial, presetTo }: { initial: PmThreadsResponse; presetTo: string }) {
  const router = useRouter();
  const [data, setData] = useState<PmThreadsResponse>(initial);
  const [to, setTo] = useState(presetTo);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  /** 待隐藏的会话：这是「只在你这边隐藏」的可逆操作，所以 tone=warn */
  const [pendingHide, setPendingHide] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reload(): Promise<void> {
    setData(await apiFetch<PmThreadsResponse>("/api/v1/me/pm"));
  }

  async function send(): Promise<void> {
    if (to.trim().length === 0 || body.trim().length === 0) {
      setError("收件人和内容都要填");
      return;
    }
    setPending("send");
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ ok: true; thread_id: number }>("/api/v1/me/pm", {
        method: "POST",
        body: JSON.stringify({ to: to.trim(), body: body.trim() }),
      });
      setBody("");
      await reload();
      setNotice("已发送");
      router.refresh();
      router.push(`/me/pm/${String(result.thread_id)}`);
    } catch (caught) {
      setError(errorText(caught, "发送失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function hide(id: number): Promise<void> {
    setPending(`hide-${String(id)}`);
    setError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/me/pm/${String(id)}`, {
        method: "DELETE",
        body: JSON.stringify({}),
      });
      await reload();
      setNotice("已从你的列表移除");
      setPendingHide(null);
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "删除失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <Panel title="写私信" description="填用户名或用户 id；对方关闭收件或与你互相屏蔽时会发送失败。">
        <div className="grid gap-3">
          <Field label="收件人" htmlFor="pm-to" required>
            <Input
              id="pm-to"
              value={to}
              placeholder="用户名或用户 id"
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
          <Field label="内容" htmlFor="pm-body" required>
            <Textarea
              id="pm-body"
              rows={4}
              maxLength={4000}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </Field>
          <div className="flex items-center gap-2">
            <Button type="button" variant="primary" disabled={pending !== null} onClick={() => void send()}>
              {pending === "send" ? "发送中…" : "发送"}
            </Button>
            <span className="ml-auto font-mono text-2xs text-fg-2">{body.length}/4000</span>
          </div>
        </div>
      </Panel>

      <Panel
        title={data.unread_total > 0 ? `会话（${String(data.unread_total)} 条未读）` : "会话"}
        flush
      >
        {data.items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="还没有私信"
              description="在上面的写信框里给某位用户发第一条消息。"
              actions={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => document.getElementById("pm-to")?.focus()}
                >
                  去写第一条
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((thread: PmThread) => (
              <li key={thread.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60">
                <Link href={`/me/pm/${String(thread.id)}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <b className="truncate text-sm">{thread.peer_name}</b>
                    <Badge tone="outline">{thread.peer_class.name}</Badge>
                    {thread.unread > 0 && <Badge tone="danger">{thread.unread} 未读</Badge>}
                    <time className="ml-auto shrink-0 text-2xs text-fg-2">
                      {formatRelativeTime(thread.last_message_at)}
                    </time>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-fg-2">
                    {thread.last_from_me ? "我：" : ""}
                    {thread.preview}
                  </p>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending !== null}
                  onClick={() => setPendingHide(thread.id)}
                >
                  删除
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <ConfirmDialog
        open={pendingHide !== null}
        onOpenChange={(next) => {
          if (!next) setPendingHide(null);
        }}
        title="从你的列表里移除这条会话？"
        description="只在你这边隐藏，对方仍然能看到完整对话。之后对方再发消息，会话会重新出现。"
        confirmLabel="移除会话"
        tone="warn"
        pending={pending !== null}
        onConfirm={() => {
          if (pendingHide !== null) void hide(pendingHide);
        }}
      />
    </div>
  );
}
