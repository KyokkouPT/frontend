"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ShieldBan, UserMinus, UserPlus, X } from "lucide-react";
import type { FriendshipState, FriendshipStatus } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { Button } from "./ui/button";
import { Notice } from "./notice";

/**
 * 用户主页上的关系操作：加好友 / 确认 / 删除 / 屏蔽。
 *
 * 状态完全由后端给（`friendshipState`），前端不自己推导，
 * 避免两边对"待确认"的判定不一致。
 */
export function FriendActions({
  username,
  initial,
  loggedIn,
}: {
  username: string;
  initial: FriendshipStatus;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<FriendshipStatus>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loggedIn) return null;

  const encoded = encodeURIComponent(username);

  async function run(label: string, action: () => Promise<FriendshipState>) {
    setPending(true);
    setError(null);
    try {
      const next = await action();
      setStatus(next.status);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(caught.fields?.[0]?.message ?? caught.message);
      } else {
        setError(`${label}失败，请稍后重试`);
      }
    } finally {
      setPending(false);
    }
  }

  const sendRequest = () =>
    run("加好友", () =>
      apiPost<FriendshipState>(`/api/v1/users/${encoded}/friendship`, {}),
    );

  const acceptRequest = () =>
    run("确认好友", () =>
      apiPost<FriendshipState>(`/api/v1/users/${encoded}/friendship/accept`, {}),
    );

  const removeFriend = () =>
    run("解除好友", () =>
      apiFetch<FriendshipState>(`/api/v1/users/${encoded}/friendship`, { method: "DELETE" }),
    );

  /**
   * 屏蔽后双方在对方视角下都不可见（隐私语义），所以本页会立刻变成 404。
   * 因此屏蔽成功后直接跳到好友页的黑名单，而不是让用户停在 404 上。
   */
  const block = async () => {
    setPending(true);
    setError(null);
    try {
      await apiPost<FriendshipState>(`/api/v1/users/${encoded}/block`, {});
      router.push("/me/friends");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? (caught.fields?.[0]?.message ?? caught.message)
          : "屏蔽失败，请稍后重试",
      );
      setPending(false);
    }
  };

  const unblock = () =>
    run("解除屏蔽", () =>
      apiFetch<FriendshipState>(`/api/v1/users/${encoded}/block`, { method: "DELETE" }),
    );

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {status === "none" && (
          <Button variant="default" disabled={pending} onClick={() => void sendRequest()}>
            <UserPlus className="size-4" />
            {pending ? "处理中…" : "加好友"}
          </Button>
        )}

        {status === "pending_out" && (
          <>
            <span className="text-xs text-fg-2">已发出申请，等待对方确认</span>
            <Button variant="default" disabled={pending} onClick={() => void removeFriend()}>
              <X className="size-4" />
              取消申请
            </Button>
          </>
        )}

        {status === "pending_in" && (
          <>
            <span className="text-xs text-accent">对方向你发送了好友申请</span>
            <Button variant="primary" disabled={pending} onClick={() => void acceptRequest()}>
              <Check className="size-4" />
              接受
            </Button>
            <Button variant="default" disabled={pending} onClick={() => void removeFriend()}>
              拒绝
            </Button>
          </>
        )}

        {status === "friends" && (
          <>
            <span className="text-xs text-ok">已是好友</span>
            <Button variant="default" disabled={pending} onClick={() => void removeFriend()}>
              <UserMinus className="size-4" />
              解除好友
            </Button>
          </>
        )}

        {status === "blocked_by_me" ? (
          <Button variant="default" disabled={pending} onClick={() => void unblock()}>
            <ShieldBan className="size-4" />
            {pending ? "处理中…" : "解除屏蔽"}
          </Button>
        ) : (
          status !== "blocked_me" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => void block()}
              className="text-xs text-fg-2 hover:text-danger disabled:opacity-50"
            >
              屏蔽该用户
            </button>
          )
        )}
      </div>

      {status === "blocked_by_me" && (
        <p className="text-2xs text-fg-2">
          已屏蔽：双方在对方视角下不可见，好友关系已解除。
        </p>
      )}

      {error && <Notice tone="warn">{error}</Notice>}
    </div>
  );
}
