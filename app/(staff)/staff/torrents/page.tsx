import { notFound, redirect } from "next/navigation";
import type { StaffTorrentListResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import {
  StaffTorrentTable,
  type StaffTorrentFilters,
} from "@/components/staff-torrent-table";

export const dynamic = "force-dynamic";

export const metadata = { title: "种子管理" };

const PAGE_SIZE = 30;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function all(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

export default async function StaffTorrentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/torrents");
  if (!bootstrap.permissions.includes("staff.review")) notFound();

  const params = await searchParams;
  const filters: StaffTorrentFilters = {
    q: first(params.q),
    section: first(params.section),
    status: first(params.status),
    promo: first(params.promo),
    uploader: first(params.uploader),
    cursors: all(params.cursor).filter((value) => value.length > 0),
  };

  const search = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (filters.q) search.set("q", filters.q);
  if (filters.section) search.set("section", filters.section);
  if (filters.status) search.set("status", filters.status);
  if (filters.promo) search.set("promo", filters.promo);
  if (filters.uploader) search.set("uploader", filters.uploader);

  let data: StaffTorrentListResponse;
  try {
    const firstPage = await serverFetch<StaffTorrentListResponse>(
      `/api/v1/staff/torrents?${search.toString()}`,
    );
    const items = [...firstPage.items];
    let nextCursor = firstPage.next_cursor;

    // 与浏览页一致：URL 里带游标链，服务端逐页取回再合并。
    for (const cursor of filters.cursors) {
      if (nextCursor === null) break;
      const pageSearch = new URLSearchParams(search.toString());
      pageSearch.set("cursor", cursor);
      const page = await serverFetch<StaffTorrentListResponse>(
        `/api/v1/staff/torrents?${pageSearch.toString()}`,
      );
      if (page.items.length === 0) break;
      items.push(...page.items);
      nextCursor = page.next_cursor;
    }

    data = { items, next_cursor: nextCursor, total: firstPage.total };
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="种子管理" description="搜索并编辑已发布的种子" />
        <Panel title="列表加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="种子管理"
        count={`${String(data.total)} 条`}
        description="改促销、零魔、标签、描述与分区；每个动作都会写审计。"
      />
      <StaffTorrentTable
        data={data}
        filters={filters}
        sections={bootstrap.sections.map((section) => ({
          slug: section.slug,
          name: section.name,
          categories: section.categories.map((category) => ({
            slug: category.slug,
            name: category.name,
          })),
        }))}
        canBulkMove={bootstrap.permissions.includes("staff.settings")}
      />
    </>
  );
}
