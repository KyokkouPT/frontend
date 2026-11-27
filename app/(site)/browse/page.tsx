import type { TorrentListResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import {
  buildApiSearch,
  filterableFieldsFor,
  parseBrowseFilters,
} from "@/lib/browse-filters";
import { BrowseExplorer } from "@/components/browse-explorer";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/ui/panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "浏览" };

const PAGE_SIZE = 20;

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseBrowseFilters(params);

  const bootstrap = await getBootstrap();
  const sections = bootstrap?.sections ?? [];
  const filterableFields = filterableFieldsFor(sections, filters.section);

  const search = buildApiSearch(filters, { limit: PAGE_SIZE });

  let initial: { items: TorrentListResponse["items"]; next_cursor: string | null };
  try {
    const first = await serverFetch<TorrentListResponse>(`/api/v1/torrents?${search.toString()}`);
    const items = [...first.items];
    let nextCursor = first.next_cursor;

    /*
     * URL 里带着「已翻过的页」游标链，服务端按链路逐页取回再合并。
     * 游标语义是「id 小于该值」，各页可独立请求，结果与连续点「加载更多」一致，
     * 但刷新、分享、前进/后退都能复原同一个列表。
     */
    for (const cursor of filters.cursors) {
      if (!nextCursor) break;
      const pageSearch = new URLSearchParams(search.toString());
      pageSearch.set("cursor", cursor);
      const page = await serverFetch<TorrentListResponse>(`/api/v1/torrents?${pageSearch.toString()}`);
      if (page.items.length === 0) break;
      items.push(...page.items);
      nextCursor = page.next_cursor;
    }

    initial = { items, next_cursor: nextCursor };
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="浏览" description="按分区、促销、字段筛选与排序" />
        <Panel title="列表加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  // URL 里残留当前分区不存在的字段时明确提示；后端会忽略这些条件。
  const inactiveFields = Object.keys(filters.fields).filter(
    (key) => !filterableFields.some((field) => field.key === key.replace(/\.(min|max)$/, "")),
  );

  return (
    <>
      <PageHeader
        title="浏览"
        count={`${String(initial.items.length)} 条`}
        description="支持分区、分类、促销、字段组合筛选；筛选状态保存在网址里，可直接分享。"
      />
      {inactiveFields.length > 0 && (
        <Notice tone="warn" className="mb-4">
          {`已忽略不属于当前分区的字段：${inactiveFields.map((key) => `field.${key}`).join("、")}。切换分区会自动清理。`}
        </Notice>
      )}
      <BrowseExplorer
        items={initial.items}
        nextCursor={initial.next_cursor}
        filters={filters}
        sections={sections}
        filterableFields={filterableFields}
        canDownload={Boolean(bootstrap?.me)}
      />
    </>
  );
}
