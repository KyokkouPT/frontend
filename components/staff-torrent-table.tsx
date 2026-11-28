"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Promo, StaffTorrentListResponse, TorrentStatus } from "@kyokkou/contracts";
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
}: {
  data: StaffTorrentListResponse;
  filters: StaffTorrentFilters;
  sections: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [queryDraft, setQueryDraft] = useState(filters.q);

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
          <Button type="submit" variant="primary" className="h-10 md:h-[34px]" disabled={pending}>
            搜索
          </Button>
          {hasFilters && (
            <Button
              type="button"
              variant="default"
              className="h-10 md:h-[34px]"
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
