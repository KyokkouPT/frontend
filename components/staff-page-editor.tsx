"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StaffPageItem, StaffPagesResponse, UploadQuotaResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost, apiUpload } from "@/lib/api/client";
import { formatBytes, formatDateTime, formatRelativeTime } from "@/lib/format";
import { useBootstrap } from "./providers/bootstrap-provider";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { ConfirmDialog } from "./ui/confirm-dialog";

type Draft = {
  id: number | null;
  slug: string;
  title: string;
  body: string;
  published: boolean;
  showInNav: boolean;
  navOrder: string;
  minClassRank: string;
};

function blankDraft(): Draft {
  return {
    id: null,
    slug: "",
    title: "",
    body: "",
    published: false,
    showInNav: false,
    navOrder: "100",
    minClassRank: "0",
  };
}

function toDraft(item: StaffPageItem): Draft {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    body: item.body,
    published: item.published,
    showInNav: item.show_in_nav,
    navOrder: String(item.nav_order),
    minClassRank: String(item.min_class_rank),
  };
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError
    ? (error.fields?.[0]?.message ?? error.message)
    : fallback;
}

/**
 * 自定义页面管理。
 *
 * 左边列表、右边编辑；新建与编辑共用同一个表单，`id === null` 表示新建。
 *
 * 「进导航」只有在已发布时才有意义，所以勾选发布前会把该开关禁用并说明原因 ——
 * 后端同样会过滤（草稿永远不进导航），前端只是不制造无效操作。
 */
export function StaffPageEditor({ initial }: { initial: StaffPagesResponse }) {
  const router = useRouter();
  const bootstrap = useBootstrap();
  const uploads = bootstrap?.uploads ?? null;
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<StaffPageItem[]>(initial.items);
  const [draft, setDraft] = useState<Draft>(blankDraft());
  const [pending, setPending] = useState<string | null>(null);
  /** 待删除的页面：删除不可恢复 */
  const [pendingDelete, setPendingDelete] = useState<StaffPageItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quota, setQuota] = useState<UploadQuotaResponse | null>(null);

  const ranks = initial.ranks;

  /**
   * 用量单独取一次：bootstrap 每次导航都会请求，把两个聚合查询塞进去不划算。
   * 上传成功后重新拉，保证"今天还能传几张"是准的。
   */
  async function refreshQuota(): Promise<void> {
    try {
      setQuota(await apiFetch<UploadQuotaResponse>("/api/v1/uploads/quota"));
    } catch {
      // 配额只是辅助信息，取不到不影响上传本身。
      setQuota(null);
    }
  }

  useEffect(() => {
    if (uploads?.images_enabled) void refreshQuota();
    // 只在挂载时取一次；上传成功后会手动刷新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function patch(next: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...next }));
  }

  async function reload(): Promise<void> {
    const data = await apiFetch<StaffPagesResponse>("/api/v1/staff/pages");
    setItems(data.items);
  }

  async function save(): Promise<void> {
    setPending("save");
    setError(null);
    setNotice(null);
    try {
      const payload = {
        slug: draft.slug.trim(),
        title: draft.title.trim(),
        body: draft.body,
        published: draft.published,
        show_in_nav: draft.showInNav,
        nav_order: Number(draft.navOrder) || 0,
        min_class_rank: Number(draft.minClassRank) || 0,
      };

      if (draft.id === null) {
        await apiPost<{ ok: true; id: number }>("/api/v1/staff/pages", payload);
        setNotice("已创建");
      } else {
        await apiFetch<{ ok: true }>(`/api/v1/staff/pages/${String(draft.id)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setNotice("已保存");
      }

      await reload();
      setDraft(blankDraft());
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "保存失败，请稍后重试"));
    } finally {
      setPending(null);
    }
  }

  /**
   * 上传图片并把 `![](url)` 插到正文光标处。
   *
   * 站点关闭上传时后端返回 403 `uploads_disabled`，这里把提示原样显示，
   * 不做"看起来成功"的乐观更新。
   */
  async function uploadImage(file: File): Promise<void> {
    setPending("upload");
    setError(null);
    setNotice(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const result = await apiUpload<{ ok: true; url: string; size: number }>(
        "/api/v1/uploads/image",
        form,
      );

      const snippet = `![${file.name.replace(/[\[\]]/g, "")}](${result.url})`;
      const element = bodyRef.current;
      if (element) {
        const start = element.selectionStart;
        const end = element.selectionEnd;
        const next = `${draft.body.slice(0, start)}${snippet}${draft.body.slice(end)}`;
        patch({ body: next });
        requestAnimationFrame(() => {
          element.focus();
          const cursor = start + snippet.length;
          element.setSelectionRange(cursor, cursor);
        });
      } else {
        patch({ body: `${draft.body}
${snippet}
` });
      }

      setNotice(`已插入图片（${String(Math.round(result.size / 1024))} KB）`);
      await refreshQuota();
    } catch (caught) {
      setError(errorText(caught, "图片上传失败，请稍后重试"));
    } finally {
      setPending(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove(item: StaffPageItem): Promise<void> {
    setPending(`delete-${String(item.id)}`);
    setError(null);
    setNotice(null);
    try {
      await apiFetch<{ ok: true }>(`/api/v1/staff/pages/${String(item.id)}`, {
        method: "DELETE",
        body: JSON.stringify({}),
      });
      if (draft.id === item.id) setDraft(blankDraft());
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
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <Panel
          title={`页面（${String(items.length)}）`}
          right={
            <Button type="button" variant="default" onClick={() => setDraft(blankDraft())}>
              新建
            </Button>
          }
          flush
        >
          {items.length === 0 ? (
            <div className="p-4">
              <EmptyState title="还没有页面" description="新建一个，用 Markdown 写内容。" />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={
                    draft.id === item.id
                      ? "grid gap-1 bg-surface-2/70 px-3 py-2.5"
                      : "grid gap-1 px-3 py-2.5 transition-colors hover:bg-surface-2/50"
                  }
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="min-w-0 truncate text-left text-sm font-medium hover:text-accent"
                      onClick={() => setDraft(toDraft(item))}
                    >
                      {item.title}
                    </button>
                    {item.published ? (
                      <Badge tone="ok">已发布</Badge>
                    ) : (
                      <Badge tone="muted">草稿</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-2xs text-fg-2">
                    <code className="font-mono">/p/{item.slug}</code>
                    {item.show_in_nav && item.published && <span>· 导航 # {item.nav_order}</span>}
                    {item.min_class_rank > 0 && <span>· 需 rank {item.min_class_rank}</span>}
                    <span className="ml-auto">{formatRelativeTime(item.updated_at)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-2xs text-accent hover:underline"
                      onClick={() => setDraft(toDraft(item))}
                    >
                      编辑
                    </button>
                    {item.published && (
                      <Link href={`/p/${item.slug}`} className="text-2xs text-fg-2 hover:text-accent">
                        预览
                      </Link>
                    )}
                    <button
                      type="button"
                      className="ml-auto text-2xs text-danger/80 hover:text-danger"
                      disabled={pending !== null}
                      onClick={() => setPendingDelete(item)}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={draft.id === null ? "新建页面" : `编辑：${draft.title || "未命名"}`}
          description="正文是 Markdown；保存后立即对可见用户生效"
        >
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="标题"
                htmlFor="page-title"
                required
                hint="显示在页头和导航里"
              >
                <Input
                  id="page-title"
                  value={draft.title}
                  onChange={(event) => patch({ title: event.target.value })}
                />
              </Field>
              <Field
                label="slug"
                htmlFor="page-slug"
                required
                hint="地址是 /p/<slug>；2–64 位小写字母/数字/连字符"
              >
                <Input
                  id="page-slug"
                  value={draft.slug}
                  placeholder="new-user-guide"
                  onChange={(event) => patch({ slug: event.target.value })}
                />
              </Field>
            </div>

            <Field
              label="正文（Markdown）"
              htmlFor="page-body"
              required
              hint="支持表格、代码块、引用；BBCode 也会被兼容渲染"
            >
              <Textarea
                id="page-body"
                ref={bodyRef}
                rows={18}
                className="font-mono text-xs"
                spellCheck={false}
                value={draft.body}
                onChange={(event) => patch({ body: event.target.value })}
              />
            </Field>

            {uploads?.images_enabled ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(file);
                  }}
                />
                <Button
                  type="button"
                  variant="default"
                  disabled={pending !== null}
                  onClick={() => fileRef.current?.click()}
                >
                  {pending === "upload" ? "上传中…" : "上传图片"}
                </Button>
                <span className="text-2xs text-fg-2">
                  插入到光标处；PNG / JPEG / GIF / WebP，单张≤{" "}
                  {((uploads.max_image_bytes ?? 0) / 1024 / 1024).toFixed(2)} MB
                </span>
                {quota && (
                  <span className="text-2xs text-fg-2">
                    {quota.daily_limit > 0
                      ? `今天已传 ${String(quota.used_today)}/${String(quota.daily_limit)} 张`
                      : "张数不限"}
                    {" · "}
                    {quota.total_limit > 0
                      ? `空间 ${formatBytes(quota.used_bytes)} / ${formatBytes(quota.total_limit)}`
                      : "空间不限"}
                  </span>
                )}
              </div>
            ) : (
              <Notice tone="info">
                站点已关闭图片上传；已上传的图片仍可访问，正文里原有的图片引用不受影响。
              </Notice>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="排序" htmlFor="page-order" hint="数字小的排前面">
                <Input
                  id="page-order"
                  type="number"
                  min={0}
                  max={9999}
                  value={draft.navOrder}
                  onChange={(event) => patch({ navOrder: event.target.value })}
                />
              </Field>
              <Field label="可见门槛" htmlFor="page-rank" hint="0 = 所有人（含游客）">
                <Select
                  id="page-rank"
                  value={draft.minClassRank}
                  onChange={(event) => patch({ minClassRank: event.target.value })}
                >
                  <option value="0">所有人（含游客）</option>
                  {ranks.map((item) => (
                    <option key={item.slug} value={String(item.rank)}>
                      rank ≥ {String(item.rank)}（{item.name}）
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="开关" hint="草稿不会进导航，即使勾了「进导航」">
                <div className="grid gap-1.5">
                  <label className="flex items-center gap-1.5 text-xs text-fg-1">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-accent"
                      checked={draft.published}
                      onChange={(event) => patch({ published: event.target.checked })}
                    />
                    已发布
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-fg-1">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-accent"
                      checked={draft.showInNav}
                      disabled={!draft.published}
                      onChange={(event) => patch({ showInNav: event.target.checked })}
                    />
                    进站内导航
                  </label>
                </div>
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primary"
                disabled={pending !== null}
                onClick={() => void save()}
              >
                {pending === "save" ? "保存中…" : draft.id === null ? "创建" : "保存"}
              </Button>
              {draft.id !== null && (
                <Button type="button" variant="ghost" onClick={() => setDraft(blankDraft())}>
                  取消编辑
                </Button>
              )}
              {draft.id !== null && (
                <span className="text-2xs text-fg-2">
                  最近更新：
                  {formatDateTime(items.find((item) => item.id === draft.id)?.updated_at ?? Date.now())}
                </span>
              )}
            </div>
          </div>
        </Panel>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title={pendingDelete ? `删除页面「${pendingDelete.title}」？` : "删除页面"}
        description="页面内容会被永久删除，且不能恢复。已有链接会返回 404。"
        confirmLabel="删除页面"
        pending={pending !== null}
        onConfirm={() => {
          if (pendingDelete) void remove(pendingDelete);
        }}
      />
    </div>
  );
}
