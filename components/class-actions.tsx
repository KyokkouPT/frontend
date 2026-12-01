"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { ConfirmDialog } from "./ui/confirm-dialog";

export function ClassDeleteButton({ slug, name }: { slug: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/staff/classes/${slug}`, { method: "DELETE" });
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "删除失败");
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={pending}
        className="text-xs text-fg-2 underline decoration-line underline-offset-2 hover:text-danger disabled:opacity-50"
      >
        删除
      </button>
      {error && !open && <span className="max-w-56 text-2xs text-danger">{error}</span>}

      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError(null);
        }}
        title={`删除等级「${name}」？`}
        description="仍有用户属于该等级时，服务端会拒绝这次删除。"
        confirmLabel="删除等级"
        pending={pending}
        error={error}
        onConfirm={() => void remove()}
      />
    </span>
  );
}
