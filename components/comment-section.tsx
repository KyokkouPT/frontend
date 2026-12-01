"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CommentItem, CommentsResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import { Avatar } from "./ui/avatar";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const MAX = 4000;

/** 头像底色：按用户名稳定散列，同一个人在各处颜色一致。 */
function hashHue(name: string): number {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 360;
  }
  return hash;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 种子评论区。
 *
 * 一层回复：顶层评论下面挂回复，回复不能再被回复（后端会拒）。
 * 被屏蔽者的评论后端根本不返回，所以这里不需要额外的过滤逻辑。
 *
 * 删除 / 编辑失败时**不乐观更新**：先等后端确认，避免"看起来删了其实没删"。
 */
export function CommentSection({ torrentId, initial }: { torrentId: number; initial: CommentsResponse }) {
  const router = useRouter();
  const [data, setData] = useState<CommentsResponse>(initial);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: number; name: string } | null>(null);
  const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  /** 待删除评论：staff=true 时需要填写理由（写进审计） */
  const [pendingDelete, setPendingDelete] = useState<{ id: number; staff: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const base = `/api/v1/torrents/${String(torrentId)}/comments`;

  async function reload(): Promise<void> {
    const next = await apiFetch<CommentsResponse>(`${base}?limit=20`);
    setData(next);
  }

  async function submit(): Promise<void> {
    const text = body.trim();
    if (text.length === 0) {
      setError("评论内容不能为空");
      return;
    }
    setPending("create");
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ ok: true; id: number }>(base, {
        method: "POST",
        body: JSON.stringify({ body: text, parent_id: replyTo?.id ?? null }),
      });
      setBody("");
      setReplyTo(null);
      await reload();
      setNotice("已发表");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "发表失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function saveEdit(): Promise<void> {
    if (!editing) return;
    setPending("edit");
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/comments/${String(editing.id)}`, {
        method: "PUT",
        body: JSON.stringify({ body: editing.body.trim() }),
      });
      setEditing(null);
      await reload();
      setNotice("已保存修改");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "保存失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function remove(id: number, staff: boolean, reason: string | null = null): Promise<void> {
    setPending(`delete-${String(id)}`);
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ ok: true; removed: number }>(`/api/v1/comments/${String(id)}`, {
        method: "DELETE",
        body: JSON.stringify(reason === null ? {} : { reason }),
      });
      await reload();
      setNotice("已删除");
      setPendingDelete(null);
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "删除失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  const totalText = data.total > 0 ? `（${String(data.total)} 条）` : "";

  return (
    <Panel title={`评论${totalText}`} description="只支持一层回复；被屏蔽用户的评论不会显示。">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <div className="grid gap-4">
        {data.can_comment ? (
          <div className="grid gap-2">
            {replyTo && (
              <div className="flex items-center gap-2 text-xs text-fg-2">
                正在回复 <b className="text-fg-1">{replyTo.name}</b>
                <Button type="button" variant="ghost" onClick={() => setReplyTo(null)}>
                  取消
                </Button>
              </div>
            )}
            <Textarea
              aria-label="评论内容"
              rows={3}
              maxLength={MAX}
              value={body}
              placeholder={replyTo ? `回复 ${replyTo.name}…` : "说点什么…（支持 Markdown）"}
              onChange={(event) => setBody(event.target.value)}
            />
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                disabled={pending !== null}
                onClick={() => void submit()}
              >
                {pending === "create" ? "发表中…" : replyTo ? "发表回复" : "发表评论"}
              </Button>
              <span className="ml-auto font-mono text-2xs text-fg-2">
                {body.length}/{MAX}
              </span>
            </div>
          </div>
        ) : (
          <Notice tone="info">{data.cannot_reason ?? "当前不能发表评论"}</Notice>
        )}

        {data.items.length === 0 ? (
          <EmptyState title="还没有评论" description="第一条评论可以是你。" />
        ) : (
          <ul className="grid gap-4">
            {data.items.map((item) => (
              <li key={item.id} className="grid gap-3">
                <CommentRow
                  item={item}
                  editing={editing}
                  setEditing={setEditing}
                  onSaveEdit={() => void saveEdit()}
                  onDelete={(staff) => setPendingDelete({ id: item.id, staff })}
                  onReply={() => setReplyTo({ id: item.id, name: item.author_name })}
                  pending={pending}
                  canModerate={data.can_moderate}
                />
                {item.replies.length > 0 && (
                  <ul className="ml-6 grid gap-3 border-l border-line pl-4">
                    {item.replies.map((reply) => (
                      <li key={reply.id}>
                        <CommentRow
                          item={reply}
                          reply
                          editing={editing}
                          setEditing={setEditing}
                          onSaveEdit={() => void saveEdit()}
                          onDelete={(staff) => setPendingDelete({ id: reply.id, staff })}
                          pending={pending}
                          canModerate={data.can_moderate}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        {data.next_cursor !== null && (
          <div className="flex justify-center">
            <Button
              type="button"
              variant="default"
              disabled={pending !== null}
              onClick={() => {
                setPending("more");
                void apiFetch<CommentsResponse>(`${base}?limit=20&before=${String(data.next_cursor)}`)
                  .then((next) => {
                    setData((current) => ({
                      ...next,
                      items: [...current.items, ...next.items],
                    }));
                  })
                  .catch((caught: unknown) => setError(errorText(caught, "加载失败")))
                  .finally(() => setPending(null));
              }}
            >
              {pending === "more" ? "加载中…" : "加载更多"}
            </Button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title="删除这条评论？"
        description={
          pendingDelete?.staff
            ? "站务删除会保留理由，并写进审计日志；作者会收到通知。"
            : "删除后这条评论不再对其他用户显示；作者本人也看不到了。"
        }
        confirmLabel="删除评论"
        tone="danger"
        requireReason={
          pendingDelete?.staff
            ? { label: "删除理由", hint: "至少 2 个字，会写进审计日志", minLength: 2 }
            : undefined
        }
        pending={pending !== null}
        onConfirm={(reason) => {
          if (!pendingDelete) return;
          void remove(pendingDelete.id, pendingDelete.staff, pendingDelete.staff ? reason : null);
        }}
      />
    </Panel>
  );
}

type RowItem = CommentItem | CommentItem["replies"][number];

function CommentRow({
  item,
  reply = false,
  editing,
  setEditing,
  onSaveEdit,
  onDelete,
  onReply,
  pending,
  canModerate,
}: {
  item: RowItem;
  reply?: boolean;
  /** 有无站务删除权限：有则对别人的评论显示「站务删除」。 */
  canModerate: boolean;
  editing: { id: number; body: string } | null;
  setEditing: (value: { id: number; body: string } | null) => void;
  onSaveEdit: () => void;
  onDelete: (staff: boolean) => void;
  onReply?: () => void;
  pending: string | null;
}) {
  const isEditing = editing?.id === item.id;

  return (
    <article className="grid gap-1.5">
      <header className="flex flex-wrap items-center gap-2 text-xs">
        <Avatar name={item.author_name} hue={hashHue(item.author_name)} size="sm" />
        <a href={`/u/${encodeURIComponent(item.author_name)}`} className="font-medium text-fg-0 hover:text-accent">
          {item.author_name}
        </a>
        <Badge tone="outline">{item.author_class.name}</Badge>
        {item.reply_to && <span className="text-fg-2">回复 {item.reply_to}</span>}
        <time className="ml-auto text-fg-2">{formatDateTime(item.created_at)}</time>
      </header>

      {isEditing ? (
        <div className="grid gap-2">
          <Textarea
            aria-label="编辑评论"
            rows={3}
            maxLength={MAX}
            value={editing.body}
            onChange={(event) => setEditing({ id: item.id, body: event.target.value })}
          />
          <div className="flex gap-2">
            <Button type="button" variant="primary" disabled={pending !== null} onClick={onSaveEdit}>
              保存
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              取消
            </Button>
          </div>
        </div>
      ) : (
        <p className={item.deleted ? "text-sm whitespace-pre-wrap text-fg-2 italic" : "text-sm whitespace-pre-wrap"}>
          {item.body}
        </p>
      )}

      {!isEditing && !item.deleted && (
        <div className="flex flex-wrap items-center gap-2 text-2xs text-fg-2">
          {onReply && (
            <button type="button" className="hover:text-accent" onClick={onReply}>
              回复
            </button>
          )}
          {item.can_edit && (
            <button
              type="button"
              className="hover:text-accent"
              onClick={() => setEditing({ id: item.id, body: item.body })}
            >
              编辑
            </button>
          )}
          {item.can_delete && (
            <button type="button" className="hover:text-danger" onClick={() => onDelete(false)}>
              删除
            </button>
          )}
          {canModerate && !item.can_delete && (
            <button
              type="button"
              className="text-danger/80 hover:text-danger"
              onClick={() => onDelete(true)}
            >
              站务删除
            </button>
          )}
          {!reply && <span className="ml-auto">{item.edited_at !== null ? "已编辑" : ""}</span>}
        </div>
      )}

      {item.deleted && (
        <p className="text-2xs text-fg-2">
          已删除{item.delete_reason ? `：${item.delete_reason}` : ""}
        </p>
      )}
    </article>
  );
}
