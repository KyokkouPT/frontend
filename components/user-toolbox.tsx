"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StaffUserItem } from "@kyokkou/contracts";
import { Ban, CheckCircle2, Pencil, Trash2 } from "lucide-react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { IconButton } from "./ui/button";

const linkClass =
  "grid size-(--control-h-sm) place-items-center rounded-sm border border-line bg-surface-1 text-fg-1 " +
  "transition-colors duration-150 ease-out hover:border-line-strong hover:text-fg-0";

export function UserToolbox({ user }: { user: StaffUserItem }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function toggleStatus() {
    setPending(true);
    setError(null);
    try {
      await apiFetch(
        `/api/v1/staff/users/${String(user.id)}/${user.status === "active" ? "suspend" : "restore"}`,
        { method: "POST", body: "{}" },
      );
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "操作失败");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/staff/users/${String(user.id)}`, { method: "DELETE" });
      setConfirmOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "删除失败");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <Link
          href={`/staff/users/${String(user.id)}`}
          title="编辑"
          aria-label={`编辑 ${user.username}`}
          className={linkClass}
        >
          <Pencil className="size-4" />
        </Link>

        <IconButton
          label={`${user.status === "active" ? "禁用" : "启用"} ${user.username}`}
          size="sm"
          disabled={pending}
          onClick={() => void toggleStatus()}
        >
          {user.status === "active" ? <Ban className="size-4" /> : <CheckCircle2 className="size-4" />}
        </IconButton>

        <IconButton
          label={`删除 ${user.username}`}
          size="sm"
          variant="danger"
          disabled={pending}
          onClick={() => setConfirmOpen(true)}
        >
          <Trash2 className="size-4" />
        </IconButton>
      </div>

      {error && !confirmOpen && (
        <span className="max-w-56 text-pretty text-2xs leading-tight text-danger">{error}</span>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(next) => {
          setConfirmOpen(next);
          if (!next) setError(null);
        }}
        title={`删除用户「${user.username}」？`}
        description="仅允许删除无关联数据的账号（有做种记录时会失败）。此操作不可恢复。"
        confirmLabel="删除用户"
        pending={pending}
        error={error}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
