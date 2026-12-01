import Link from "next/link";
import { notFound } from "next/navigation";
import type { FriendshipState, UserProfile } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { formatBytes, formatDate, formatDuration, formatNumber, formatRatio } from "@/lib/format";
import { Breadcrumbs, PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { TorrentRow } from "@/components/torrent-row";
import { Panel } from "@/components/ui/panel";
import { StatCard } from "@/components/ui/stat";
import { FriendActions } from "@/components/friend-actions";

export const dynamic = "force-dynamic";

const ROLE_LABEL = { user: "用户", moderator: "版主", admin: "管理员" } as const;

export default async function UserPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const decoded = decodeURIComponent(name);
  const bootstrap = await getBootstrap();
  const me = bootstrap?.me ?? null;

  let profile: UserProfile;
  let friendship: FriendshipState = { status: "none" };
  try {
    profile = await serverFetch<UserProfile>(`/api/v1/users/${encodeURIComponent(decoded)}`);
    // 关系状态单独取：未登录时后端恒返回 none。
    friendship = await serverFetch<FriendshipState>(
      `/api/v1/users/${encodeURIComponent(decoded)}/friendship`,
    );
  } catch (error) {
    if (error instanceof ServerFetchError && error.status === 404) notFound();
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <Panel title="用户资料加载失败">
        <Notice tone="warn">{message}</Notice>
      </Panel>
    );
  }

  return (
    <>
      <Breadcrumbs
        items={[{ label: "首页", href: "/" }, { label: "用户" }, { label: profile.name }]}
      />

      <PageHeader
        title={profile.name}
        description={`${profile.class.name} · rank ${String(profile.class.rank)} · 加入于 ${formatDate(profile.joined_at)}`}
        actions={
          me && me.username !== profile.name ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/me/pm?to=${encodeURIComponent(profile.name)}`}
                className="inline-flex h-10 items-center rounded-sm border border-line bg-surface-1 px-3 text-sm font-medium text-fg-0 transition-colors hover:border-line-strong md:h-(--control-h-md)"
              >
                发私信
              </Link>
              <FriendActions
                username={profile.name}
                initial={friendship.status}
                loggedIn
              />
            </div>
          ) : undefined
        }
      />

      {(profile.upload_speed || profile.download_speed) && (
        <p className="mb-3 text-xs text-fg-2">
          自报带宽：
          <span className="text-fg-1">↑ {profile.upload_speed ?? "未申报"}</span>
          {" / "}
          <span className="text-fg-1">↓ {profile.download_speed ?? "未申报"}</span>
          <span className="ml-1">（用户自行申报，不代表实际限速）</span>
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="上传量" value={formatBytes(profile.uploaded)} />
        <StatCard label="实际上传量" value={formatBytes(profile.raw_uploaded)} />
        <StatCard label="下载量" value={formatBytes(profile.downloaded)} />
        <StatCard label="实际下载量" value={formatBytes(profile.raw_downloaded)} />
        <StatCard label="分享率" value={formatRatio(profile.ratio)} tone="accent" />
        <StatCard label="做种时长" value={formatDuration(profile.seedtime)} />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard label="发布" value={formatNumber(profile.published_count)} />
        <StatCard
          label="做种"
          value={profile.seeding_count === null ? "未公开" : formatNumber(profile.seeding_count)}
        />
      </div>

      <Panel
        title="最近发布"
        description={profile.published_visible ? "已通过审核的种子" : "该用户未公开发布列表"}
      >
        {profile.published_visible ? (
          profile.published.length === 0 ? (
            <p className="text-sm text-fg-2">暂无已发布的种子。</p>
          ) : (
            <div className="grid gap-2">
              {profile.published.map((torrent) => (
                <TorrentRow key={torrent.id} torrent={torrent} canDownload={Boolean(me)} />
              ))}
            </div>
          )
        ) : (
          <p className="text-sm text-fg-2">该用户关闭了公开的发布列表。</p>
        )}
      </Panel>
    </>
  );
}
