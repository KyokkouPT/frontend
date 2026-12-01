"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Promo, StaffTorrentListResponse, TorrentStatus } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatBytes, formatNumber, formatRelativeTime } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { DataTable, TBody, TD, TH, THead, TR } from "./ui/data-table";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 站务种子列表。
 *
 * 筛选状态写在 URL 里（与浏览页同一套思路），刷新/分享/前进后退都能复原；
 * 列表数据由服务端组件按 URL 取，客户端只负责改 URL。
 */

export type StaffTorrentFilters = {
  q: string;
  section: string;
  status: string;
  promo: string;
  uploader: string;
  cursors: string[];
};

export const EMPTY_STAFF_TORRENT_FILTERS: StaffTorrentFilters = {
  q: "",
  section: "",
  status: "",
  promo: "",
  uploader: "",
  cursors: [],
};

export const TORRENT_STATUS_LABEL: Record<TorrentStatus, string> = {
  pending: "待审",
  approved: "已发布",
  rejected: "已驳回",
};

const STATUS_TONE: Record<TorrentStatus, "warn" | "ok" | "danger"> = {
  pending: "warn",
  approved: "ok",
  rejected: "danger",
};

const PROMO_LABEL: Record<Promo, string> = {
  none: "无",
  free: "免费",
  "2x": "双倍",
  "50": "五折",
  "30": "三折",
};

export function buildStaffTorrentSearch(
  filters: StaffTorrentFilters,
  cursor?: string,
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.section) params.set("section", filters.section);
  if (filters.status) params.set("status", filters.status);
  if (filters.promo) params.set("promo", filters.promo);
  if (filters.uploader) params.set("uploader", filters.uploader);
  for (const value of filters.cursors) params.append("cursor", value);
  if (cursor) params.append("cursor", cursor);
  return params;
}

export function StaffTorrentTable({
  data,
  filters,
  sections,
  canBulkMove,
}: {
  data: StaffTorrentListResponse;
  filters: StaffTorrentFilters;
  sections: { slug: string; name: string; categories: { slug: string; name: string }[] }[];
  canBulkMove: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [queryDraft, setQueryDraft] = useState(filters.q);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [moving, setMoving] = useState(false);
  const [moveSection, setMoveSection] = useState(sections[0]?.slug ?? "");
  const [moveCategory, setMoveCategory] = useState(sections[0]?.categories[0]?.slug ?? "");
  const [moveResult, setMoveResult] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const moveCategories = sections.find((item) => item.slug === moveSection)?.categories ?? [];

  // refresh 后把上次的批量结果读回来显示一次（读后即清，避免反复出现）。
  useEffect(() => {
    const stored = window.sessionStorage.getItem("kp-bulk-move-result");
    if (stored) {
      window.sessionStorage.removeItem("kp-bulk-move-result");
      setMoveResult(stored);
    }
  }, []);

  function toggle(id: number) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulkMove() {
    if (selected.size === 0) return;
    setMoving(true);
    setMoveError(null);
    setMoveResult(null);
    try {
      const result = await apiFetch<{ moved: number; skipped: { id: number; reason: string }[] }>(
        "/api/v1/staff/torrents/bulk-move",
        {
          method: "POST",
          body: JSON.stringify({
            ids: [...selected],
            section: moveSection,
            category: moveCategory,
          }),
        },
      );
      const moveText =
        result.skipped.length === 0
          ? `已移动 ${String(result.moved)} 个种子。`
          : `已移动 ${String(result.moved)} 个，跳过 ${String(result.skipped.length)} 个：${result.skipped
              .slice(0, 3)
              .map((item) => `#${String(item.id)} ${item.reason}`)
              .join("；")}${result.skipped.length > 3 ? " 等" : ""}`;
      setMoveResult(moveText);
      // 结果先落到 sessionStorage：refresh 会重建组件，state 会丢。
      // 用 sessionStorage 而不是 URL，避免把操作结果塞进可分享链接。
      window.sessionStorage.setItem("kp-bulk-move-result", moveText);
      setSelected(new Set());
      router.refresh();
    } catch (caught) {
      setMoveError(caught instanceof ApiClientError ? caught.message : "批量移动失败");
    } finally {
      setMoving(false);
    }
  }

  function navigate(next: StaffTorrentFilters, cursor?: string) {
    const params = buildStaffTorrentSearch(next, cursor);
    const query = params.toString();
    startTransition(() => {
      router.push(query.length > 0 ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  function apply(patch: Partial<StaffTorrentFilters>) {
    navigate({ ...filters, ...patch, cursors: [] });
  }

  const hasFilters =
    filters.q || filters.section || filters.status || filters.promo || filters.uploader;

  return (
    <div className="grid gap-4">
      <Panel title="筛选" description="按标题、分区、状态、促销与上传者筛选；条件保存在网址里">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="分区" htmlFor="staff-torrent-section">
            <Select
              id="staff-torrent-section"
              value={filters.section}
              disabled={pending}
              onChange={(event) => apply({ section: event.target.value })}
            >
              <option value="">全部分区</option>
              {sections.map((section) => (
                <option key={section.slug} value={section.slug}>
                  {section.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="状态" htmlFor="staff-torrent-status">
            <Select
              id="staff-torrent-status"
              value={filters.status}
              disabled={pending}
              onChange={(event) => apply({ status: event.target.value })}
            >
              <option value="">全部状态</option>
              <option value="pending">待审</option>
              <option value="approved">已发布</option>
              <option value="rejected">已驳回</option>
              <option value="deleted">已删除</option>
            </Select>
          </Field>

          <Field label="促销" htmlFor="staff-torrent-promo">
            <Select
              id="staff-torrent-promo"
              value={filters.promo}
              disabled={pending}
              onChange={(event) => apply({ promo: event.target.value })}
            >
              <option value="">全部促销</option>
              {(Object.keys(PROMO_LABEL) as Promo[]).map((value) => (
                <option key={value} value={value}>
                  {PROMO_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="上传者" htmlFor="staff-torrent-uploader">
            <Input
              id="staff-torrent-uploader"
              value={filters.uploader}
              placeholder="用户名"
              disabled={pending}
              onChange={(event) => apply({ uploader: event.target.value })}
            />
          </Field>
        </div>

        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            apply({ q: queryDraft });
          }}
        >
          <Field label="搜索标题" htmlFor="staff-torrent-q" className="min-w-[220px] flex-1">
            <Input
              id="staff-torrent-q"
              value={queryDraft}
              placeholder="标题关键词"
              disabled={pending}
              onChange={(event) => setQueryDraft(event.target.value)}
            />
          </Field>
          <Button type="submit" variant="primary" className="h-10 md:h-(--control-h-md)" disabled={pending}>
            搜索
          </Button>
          {hasFilters && (
            <Button
              type="button"
              variant="default"
              className="h-10 md:h-(--control-h-md)"
              disabled={pending}
              onClick={() => {
                setQueryDraft("");
                navigate(EMPTY_STAFF_TORRENT_FILTERS);
              }}
            >
              清除
            </Button>
          )}
        </form>
      </Panel>

      {/* 结果独立显示：移动成功后选中项会清空，但结果仍要能看到 */}
      {canBulkMove && moveResult && selected.size === 0 && (
        <Notice tone="info">
          {moveResult}
          <button
            type="button"
            onClick={() => setMoveResult(null)}
            className="ml-2 underline hover:no-underline"
          >
            知道了
          </button>
        </Notice>
      )}

      {canBulkMove && selected.size > 0 && (
        <Panel
          title={`批量移动 ${String(selected.size)} 个种子`}
          description="逐个校验目标分区的必填字段；不满足的会被跳过并列出原因"
        >
          {moveError && <Notice tone="warn" className="mb-3">{moveError}</Notice>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="目标分区" htmlFor="bulk-move-section">
              <Select
                id="bulk-move-section"
                value={moveSection}
                disabled={moving}
                onChange={(event) => {
                  const next = event.target.value;
                  setMoveSection(next);
                  setMoveCategory(
                    sections.find((item) => item.slug === next)?.categories[0]?.slug ?? "",
                  );
                }}
              >
                {sections.map((section) => (
                  <option key={section.slug} value={section.slug}>
                    {section.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="目标分类" htmlFor="bulk-move-category">
              <Select
                id="bulk-move-category"
                value={moveCategory}
                disabled={moving || moveCategories.length === 0}
                onChange={(event) => setMoveCategory(event.target.value)}
              >
                {moveCategories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={moving || moveCategory === ""}
              onClick={() => void bulkMove()}
            >
              {moving ? "移动中…" : "确认移动"}
            </Button>
            <Button variant="default" disabled={moving} onClick={() => setSelected(new Set())}>
              取消选择
            </Button>
          </div>
        </Panel>
      )}

      {data.items.length === 0 ? (
        <EmptyState
          title="没有匹配的种子"
          description={hasFilters ? "尝试放宽筛选条件。" : "站内还没有任何种子。"}
          actions={
            hasFilters ? (
              <Button variant="default" onClick={() => navigate(EMPTY_STAFF_TORRENT_FILTERS)}>
                清除筛选
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Panel flush>
          <DataTable minWidth="920px">
            <THead>
              {canBulkMove && (
                <TH className="w-10">
                  <input
                    type="checkbox"
                    aria-label="全选当前页"
                    checked={data.items.length > 0 && data.items.every((item) => selected.has(item.id))}
                    onChange={(event) => {
                      if (event.target.checked) {
                        setSelected(new Set(data.items.map((item) => item.id)));
                      } else {
                        setSelected(new Set());
                      }
                    }}
                  />
                </TH>
              )}
              <TH>种子</TH>
              <TH>分区 / 分类</TH>
              <TH>状态</TH>
              <TH>促销</TH>
              <TH className="text-right">做种 / 下载</TH>
              <TH className="text-right">体积</TH>
              <TH>发布</TH>
              <TH className="text-right">操作</TH>
            </THead>
            <TBody>
              {data.items.map((torrent) => (
                <TR key={torrent.id}>
                  {canBulkMove && (
                    <TD>
                      <input
                        type="checkbox"
                        aria-label={`选择 ${torrent.name}`}
                        checked={selected.has(torrent.id)}
                        onChange={() => toggle(torrent.id)}
                      />
                    </TD>
                  )}
                  <TD className="max-w-[380px]">
                    <Link
                      href={`/staff/torrents/${String(torrent.id)}`}
                      className="line-clamp-2 font-medium text-fg-0 hover:text-accent"
                    >
                      {torrent.name}
                    </Link>
                    <p className="mt-0.5 font-mono text-2xs text-fg-2">{torrent.info_hash}</p>
                  </TD>
                  <TD className="whitespace-nowrap text-xs text-fg-1">
                    {torrent.section.name}
                    <span className="text-fg-2"> / {torrent.category.name}</span>
                  </TD>
                  <TD>
                    <div className="flex flex-wrap items-center gap-1">
                      {torrent.deleted_at !== null ? (
                        <Badge tone="danger">已删除</Badge>
                      ) : (
                        <Badge tone={STATUS_TONE[torrent.status]}>
                          {TORRENT_STATUS_LABEL[torrent.status]}
                        </Badge>
                      )}
                      {torrent.anonymous && <Badge tone="muted">匿名</Badge>}
                      {torrent.pin_level > 0 && (
                        <Badge tone={torrent.pin_level === 2 ? "warn" : "accent"}>
                          {torrent.pin_level === 2 ? "置顶★★" : "置顶★"}
                        </Badge>
                      )}
                    </div>
                  </TD>
                  <TD>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge tone={torrent.promo === "none" ? "muted" : "free"}>
                        {PROMO_LABEL[torrent.promo]}
                      </Badge>
                      {torrent.zero_bonus && <Badge tone="accent">零魔</Badge>}
                    </div>
                  </TD>
                  <TD className="text-right font-mono text-xs whitespace-nowrap">
                    <span className="text-ok">{formatNumber(torrent.seeders)}</span>
                    <span className="text-fg-2"> / </span>
                    <span className="text-warn">{formatNumber(torrent.leechers)}</span>
                  </TD>
                  <TD className="text-right font-mono text-xs whitespace-nowrap">
                    {formatBytes(torrent.size)}
                  </TD>
                  <TD className="whitespace-nowrap text-xs text-fg-2">
                    {formatRelativeTime(torrent.created_at)}
                  </TD>
                  <TD className="text-right">
                    <Link
                      href={`/staff/torrents/${String(torrent.id)}`}
                      className="inline-flex h-8 items-center rounded-sm border border-line bg-surface-1 px-2.5 text-xs text-fg-1 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-0"
                    >
                      编辑
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </DataTable>
        </Panel>
      )}

      {data.next_cursor !== null && (
        <div className="flex justify-center">
          <Button
            variant="default"
            disabled={pending}
            onClick={() => navigate(filters, String(data.next_cursor))}
          >
            {pending ? "加载中…" : "加载更多"}
          </Button>
        </div>
      )}

      {pending && <Notice tone="info">正在加载…</Notice>}
    </div>
  );
}
