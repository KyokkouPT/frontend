import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { StaffTorrentDetail } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader, Breadcrumbs } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { StaffTorrentForm } from "@/components/staff-torrent-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "编辑种子" };

export default async function StaffTorrentEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/torrents");
  if (!bootstrap.permissions.includes("staff.review")) notFound();

  const { id } = await params;
  const torrentId = Number(id);
  if (!Number.isInteger(torrentId) || torrentId <= 0) notFound();

  let torrent: StaffTorrentDetail;
  try {
    torrent = await serverFetch<StaffTorrentDetail>(`/api/v1/staff/torrents/${String(torrentId)}`);
  } catch (error) {
    if (error instanceof ServerFetchError && error.status === 404) notFound();
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="编辑种子" />
        <Panel title="种子加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "种子管理", href: "/staff/torrents" },
          { label: `#${String(torrent.id)}` },
        ]}
      />
      <PageHeader
        title="编辑种子"
        count={`#${String(torrent.id)}`}
        description={torrent.name}
        actions={
          <Link
            href="/staff/torrents"
            className="inline-flex h-(--control-h-md) items-center rounded-sm border border-line bg-surface-1 px-3 text-xs text-fg-1 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-0"
          >
            ← 返回列表
          </Link>
        }
      />
      <StaffTorrentForm
        torrent={torrent}
        canEditStructure={bootstrap.permissions.includes("staff.settings")}
        canPin={bootstrap.permissions.includes("torrent.pin")}
        canDelete={bootstrap.permissions.includes("torrent.delete")}
        canAnonymize={bootstrap.permissions.includes("torrent.anonymous")}
        sections={bootstrap.sections.map((section) => ({
          slug: section.slug,
          name: section.name,
          categories: section.categories.map((category) => ({
            slug: category.slug,
            name: category.name,
          })),
          fields: section.fields,
        }))}
        sectionFields={torrent.section_fields}
      />
    </>
  );
}
