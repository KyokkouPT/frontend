import { redirect } from "next/navigation";
import Link from "next/link";
import type { FavoritesResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { TorrentRow } from "@/components/torrent-row";

export const dynamic = "force-dynamic";

export const metadata = { title: "我的收藏" };

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/favorites");

  const params = await searchParams;
  const before = typeof params.before === "string" ? params.before : "";

  const query = new URLSearchParams({ limit: "20" });
  if (before) query.set("before", before);

  let data: FavoritesResponse;
  try {
    data = await serverFetch<FavoritesResponse>(`/api/v1/me/favorites?${query.toString()}`);
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="我的收藏" />
        <Panel title="收藏加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="我的收藏"
        count={`${String(data.total)} 条`}
        description="收藏的种子；下架的仍保留在这里，方便你确认它曾经存在。"
      />

      {data.items.length === 0 ? (
        <EmptyState
          title="还没有收藏"
          description="在种子详情页点「收藏」即可加入这里。"
          actions={
            <Link
              href="/browse"
              className="inline-flex h-10 items-center rounded-sm border border-line bg-surface-1 px-4 text-sm text-fg-1 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-0"
            >
              去浏览
            </Link>
          }
        />
      ) : (
        <div className="grid gap-2">
          {data.items.map((item) => (
            <div key={`${String(item.torrent.id)}-${String(item.created_at)}`} className="grid gap-1">
              {item.unavailable ? (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-line-strong bg-surface-1 px-4 py-3">
                  <Badge tone="muted">已下架</Badge>
                  <span className="min-w-0 flex-1 truncate text-sm text-fg-2">
                    {item.torrent.name}
                  </span>
                  <Link
                    href={`/t/${String(item.torrent.id)}`}
                    className="text-2xs text-accent hover:underline"
                  >
                    查看详情
                  </Link>
                </div>
              ) : (
                <TorrentRow torrent={item.torrent} canDownload={Boolean(bootstrap.me)} />
              )}
            </div>
          ))}
        </div>
      )}

      {data.next_cursor !== null && (
        <div className="mt-4 flex justify-center">
          <Link
            href={`/me/favorites?before=${String(data.next_cursor)}`}
            className="inline-flex h-10 items-center rounded-sm border border-line bg-surface-1 px-4 text-sm text-fg-1 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-0"
          >
            加载更多
          </Link>
        </div>
      )}
    </>
  );
}
