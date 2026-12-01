"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  SUBTITLE_EXTS,
  SUBTITLE_LANGS,
  SUBTITLE_LANG_LABEL,
  type SubtitlesResponse,
} from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiUpload } from "@/lib/api/client";
import { formatBytes, formatDateTime } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { ConfirmDialog } from "./ui/confirm-dialog";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 字幕区。
 *
 * 上传走 multipart（字段：`file` / `lang` / `title` / `anonymous`），
 * 下载走 `/subtitles/:id/download`（后端 `no-store` 并累加 hits）。
 *
 * 匿名上传时后端对别人隐藏上传者，本人与站务仍可见 —— 前端只负责把
 * 「匿名」这个选择如实传上去，不自己做权限判断。
 */
export function SubtitleSection({
  torrentId,
  initial,
}: {
  torrentId: number;
  initial: SubtitlesResponse;
}) {
  const router = useRouter();
  const [data, setData] = useState<SubtitlesResponse>(initial);
  const [lang, setLang] = useState<string>("zh");
  const [title, setTitle] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  /** 待删除字幕：staff=true（删别人的）时需要填写理由 */
  const [pendingDelete, setPendingDelete] = useState<{ id: number; staff: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function reload(): Promise<void> {
    setData(await apiFetch<SubtitlesResponse>(`/api/v1/torrents/${String(torrentId)}/subtitles`));
  }

  async function upload(): Promise<void> {
    const file = fileRef.current?.files?.[0] ?? null;
    if (!file) {
      setError("请选择字幕文件");
      return;
    }
    if (file.size > data.max_bytes) {
      setError(`字幕文件不能超过 ${formatBytes(data.max_bytes)}`);
      return;
    }

    setPending("upload");
    setError(null);
    setNotice(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("lang", lang);
      form.set("title", title.trim());
      form.set("filename", file.name);
      form.set("anonymous", anonymous ? "1" : "0");

      await apiUpload<{ ok: true; id: number }>(
        `/api/v1/torrents/${String(torrentId)}/subtitles`,
        form,
      );
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      await reload();
      setNotice("已上传");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "上传失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  async function remove(id: number, staff: boolean, reason: string | null = null): Promise<void> {
    setPending(`delete-${String(id)}`);
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/subtitles/${String(id)}`, {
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

  return (
    <Panel
      title={data.items.length > 0 ? `字幕（${String(data.items.length)}）` : "字幕"}
      description={`文本字幕，单文件上限 ${formatBytes(data.max_bytes)}；支持 ${SUBTITLE_EXTS.join(" / ")}`}
    >
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <div className="grid gap-4">
        {data.can_upload ? (
          <div className="grid gap-3 rounded-md border border-line bg-surface-1 p-3 sm:grid-cols-[140px_1fr_auto]">
            <Field label="语言" htmlFor="subtitle-lang">
              <Select
                id="subtitle-lang"
                value={lang}
                onChange={(event) => setLang(event.target.value)}
              >
                {SUBTITLE_LANGS.map((code) => (
                  <option key={code} value={code}>
                    {SUBTITLE_LANG_LABEL[code] ?? code}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="标题" htmlFor="subtitle-title" hint="留空则用文件名；同语言同标题会判重">
              <Input
                id="subtitle-title"
                value={title}
                placeholder="例如：简体中文（官方）"
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
            <Field label="文件" htmlFor="subtitle-file">
              <Input
                id="subtitle-file"
                ref={fileRef}
                type="file"
                accept={SUBTITLE_EXTS.map((ext) => `.${ext}`).join(",")}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
              <label className="flex items-center gap-1.5 text-xs text-fg-1">
                <input
                  type="checkbox"
                  className="size-3.5 accent-accent"
                  checked={anonymous}
                  onChange={(event) => setAnonymous(event.target.checked)}
                />
                匿名上传
              </label>
              <Button
                type="button"
                variant="primary"
                disabled={pending !== null}
                onClick={() => void upload()}
              >
                {pending === "upload" ? "上传中…" : "上传字幕"}
              </Button>
            </div>
          </div>
        ) : (
          <Notice tone="info">{data.cannot_reason ?? "登录后可以上传字幕"}</Notice>
        )}

        {data.items.length === 0 ? (
          <EmptyState title="还没有字幕" description="有字幕的话欢迎分享。" />
        ) : (
          <ul className="divide-y divide-line rounded-md border border-line">
            {data.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <Badge tone="outline">{item.lang_label}</Badge>
                <span className="min-w-0 truncate text-sm">{item.title}</span>
                <span className="font-mono text-2xs text-fg-2">
                  {item.ext} · {formatBytes(item.size)}
                </span>
                {item.anonymous && <Badge tone="muted">匿名</Badge>}
                <span className="text-2xs text-fg-2">
                  {item.uploader_name ?? "匿名"} · {formatDateTime(item.created_at)} · 下载 {item.hits}
                </span>
                <span className="ml-auto flex items-center gap-1.5">
                  <a
                    href={`/api/v1/subtitles/${String(item.id)}/download`}
                    className="text-xs text-accent hover:underline"
                  >
                    下载
                  </a>
                  {item.can_delete && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending !== null}
                      // 自己的字幕删掉不用理由；站务删别人的必须填（后端强制）。
                      onClick={() => setPendingDelete({ id: item.id, staff: !item.is_mine })}
                    >
                      删除
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title="删除这条字幕？"
        description={
          pendingDelete?.staff
            ? "站务删除会保留理由并写进审计日志；上传者会收到通知。"
            : "删除后该字幕不再对其他用户可见。"
        }
        confirmLabel="删除字幕"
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
