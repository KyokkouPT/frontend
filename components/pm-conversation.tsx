"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PmConversationResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { Textarea } from "./ui/field";
import { Notice } from "./notice";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 会话详情。
 *
 * 打开即已读（后端在读接口里推游标），所以这里不做额外的"标记已读"。
 * 对方关闭收件或被屏蔽时，输入框禁用并写明原因 —— 而不是让人写完再报错。
 */
export function PmConversation({ initial }: { initial: PmConversationResponse }) {
  const router = useRouter();
  const [data, setData] = useState<PmConversationResponse>(initial);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [confirmHide, setConfirmHide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /**
   * 打开会话时后端已经把消息标记为已读，但顶栏的未读徽标来自 bootstrap，
   * 那是本页加载时算出来的旧值 —— 刷一次让布局重新取计数。
   * 只跑一次（依赖为空），不会因为内容变化反复刷新。
   */
  useEffect(() => {
    router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blocked = data.thread.blocked;
  const blockedReason = blocked
    ? "你们之间存在屏蔽关系，无法继续发送"
    : !data.thread.peer_accepts
      ? "对方当前不接受私信"
      : null;

  async function reply(): Promise<void> {
    if (body.trim().length === 0) return;
    setPending("reply");
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/me/pm/${String(data.thread.id)}`, {
        method: "POST",
        body: JSON.stringify({ body: body.trim() }),
      });
      setBody("");
      setData(await apiFetch<PmConversationResponse>(`/api/v1/me/pm/${String(data.thread.id)}`));
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "发送失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function loadOlder(): Promise<void> {
    if (data.next_before === null) return;
    setPending("older");
    setError(null);
    try {
      const older = await apiFetch<PmConversationResponse>(
        `/api/v1/me/pm/${String(data.thread.id)}?before=${String(data.next_before)}`,
      );
      setData((current) => ({
        ...current,
        items: [...older.items, ...current.items],
        next_before: older.next_before,
      }));
    } catch (caught) {
      setError(errorText(caught, "加载失败"));
    } finally {
      setPending(null);
    }
  }

  async function hide(): Promise<void> {
    setPending("hide");
    try {
      await apiFetch<{ ok: true }>(`/api/v1/me/pm/${String(data.thread.id)}`, {
        method: "DELETE",
        body: JSON.stringify({}),
      });
      router.push("/me/pm");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "删除失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-3">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/u/${encodeURIComponent(data.thread.peer_name)}`} className="text-sm font-semibold hover:text-accent">
          {data.thread.peer_name}
        </Link>
        <Badge tone="outline">{data.thread.peer_class.name}</Badge>
        <Link href="/me/pm" className="text-xs text-fg-2 hover:text-accent">
          ← 返回列表
        </Link>
        <Button type="button" variant="ghost" className="ml-auto" disabled={pending !== null} onClick={() => setConfirmHide(true)}>
          删除会话
        </Button>
      </div>

      <div className="grid gap-3 rounded-md border border-line bg-surface-1 p-4">
        {data.next_before !== null && (
          <div className="flex justify-center">
            <Button type="button" variant="default" disabled={pending !== null} onClick={() => void loadOlder()}>
              {pending === "older" ? "加载中…" : "加载更早的消息"}
            </Button>
          </div>
        )}

        {data.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-fg-2">还没有消息</p>
        ) : (
          <ul className="grid gap-3">
            {data.items.map((message) => (
              <li
                key={message.id}
                className={message.from_me ? "flex justify-end" : "flex justify-start"}
              >
                <div
                  className={
                    message.from_me
                      ? "max-w-[78%] rounded-md border border-accent/40 bg-accent/10 px-3 py-2"
                      : "max-w-[78%] rounded-md border border-line bg-surface-0 px-3 py-2"
                  }
                >
                  <div className="mb-1 flex items-center gap-2 text-2xs text-fg-2">
                    <span>{message.from_me ? "我" : message.sender_name}</span>
                    <time>{formatDateTime(message.created_at)}</time>
                  </div>
                  <p className="text-sm whitespace-pre-wrap break-words">{message.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {blockedReason !== null ? (
        <Notice tone="warn">{blockedReason}</Notice>
      ) : (
        <div className="grid gap-2">
          <Textarea
            aria-label="回复内容"
            rows={3}
            maxLength={4000}
            value={body}
            placeholder={`回复 ${data.thread.peer_name}…`}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button type="button" variant="primary" disabled={pending !== null} onClick={() => void reply()}>
              {pending === "reply" ? "发送中…" : "发送"}
            </Button>
            <span className="ml-auto font-mono text-2xs text-fg-2">{body.length}/4000</span>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmHide}
        onOpenChange={setConfirmHide}
        title="从你的列表里移除这条会话？"
        description="只在你这边隐藏，对方仍然能看到完整对话。之后对方再发消息，会话会重新出现在你的列表里。"
        confirmLabel="移除会话"
        tone="warn"
        pending={pending === "hide"}
        onConfirm={() => void hide()}
      />
    </div>
  );
}
