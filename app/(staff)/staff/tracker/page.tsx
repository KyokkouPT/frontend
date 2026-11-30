import { notFound, redirect } from "next/navigation";
import type {
  AnnounceLogsResponse,
  ClientRulesResponse,
  ClientStatsResponse,
  TrackerPolicyResponse,
  TrackerUrlsResponse,
} from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { TrackerOpsPanel } from "@/components/tracker-ops-panel";
import { ClientRulesPanel } from "@/components/client-rules-panel";
import { formatBytes, formatRelativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tracker 运营" };

export default async function StaffTrackerPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/tracker");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let policy: TrackerPolicyResponse;
  let urls: TrackerUrlsResponse;
  let clients: ClientStatsResponse;
  let logs: AnnounceLogsResponse;
  let rules: ClientRulesResponse;
  try {
    [policy, urls, clients, logs, rules] = await Promise.all([
      serverFetch<TrackerPolicyResponse>("/api/v1/staff/tracker-policy"),
      serverFetch<TrackerUrlsResponse>("/api/v1/staff/tracker-urls"),
      serverFetch<ClientStatsResponse>("/api/v1/staff/client-stats"),
      serverFetch<AnnounceLogsResponse>("/api/v1/staff/announce-logs?limit=20"),
      serverFetch<ClientRulesResponse>("/api/v1/staff/client-rules"),
    ]);
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="Tracker 运营" />
        <Panel title="数据加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Tracker 运营"
        description="announce 日志、死种清理、多 Tracker 地址与客户端分布；默认全部关闭。"
      />

      <div className="grid gap-4">
        <ClientRulesPanel initial={rules} mode={policy.policy.client_mode} />

        <TrackerOpsPanel initialPolicy={policy} initialUrls={urls.items} />

        <Panel
          title="客户端分布"
          description="按 peer_id 前缀识别的客户端家族；识别不出的归为 Unknown"
          right={<Badge tone="default" mono>{`${String(clients.total)} peers`}</Badge>}
        >
          {clients.items.length === 0 ? (
            <p className="text-sm text-fg-2">当前没有活跃 peer。</p>
          ) : (
            <DataTable minWidth="520px">
              <THead>
                <TH>客户端</TH>
                <TH className="text-right">Peers</TH>
                <TH className="text-right">做种</TH>
                <TH className="text-right">下载</TH>
              </THead>
              <TBody>
                {clients.items.map((item) => (
                  <TR key={item.family}>
                    <TD className="font-medium">{item.label}</TD>
                    <TD className="text-right font-mono text-xs">{item.peers}</TD>
                    <TD className="text-right font-mono text-xs text-ok">{item.seeders}</TD>
                    <TD className="text-right font-mono text-xs text-warn">{item.leechers}</TD>
                  </TR>
                ))}
              </TBody>
            </DataTable>
          )}
        </Panel>

        <Panel
          title="最近的 announce"
          description="仅在启用 announce 日志后有数据；默认关闭"
          flush
        >
          {logs.items.length === 0 ? (
            <p className="p-4 text-sm text-fg-2">
              还没有 announce 日志。启用上面的「announce 日志」并保存后，新的 announce 会被记录。
            </p>
          ) : (
            <DataTable minWidth="820px">
              <THead>
                <TH>时间</TH>
                <TH>用户</TH>
                <TH>种子</TH>
                <TH>事件</TH>
                <TH>客户端</TH>
                <TH className="text-right">上传 / 下载</TH>
                <TH>IP</TH>
              </THead>
              <TBody>
                {logs.items.map((item) => (
                  <TR key={item.id}>
                    <TD className="whitespace-nowrap text-xs text-fg-2">
                      {formatRelativeTime(item.created_at)}
                    </TD>
                    <TD className="text-xs">{item.username ?? "—"}</TD>
                    <TD className="max-w-[220px] truncate text-xs">{item.torrent_name ?? "—"}</TD>
                    <TD>
                      <Badge tone={item.event === "completed" ? "ok" : "muted"}>
                        {item.event ?? "—"}
                      </Badge>
                    </TD>
                    <TD className="text-xs">{item.client_name ?? "—"}</TD>
                    <TD className="text-right font-mono text-2xs whitespace-nowrap">
                      {formatBytes(item.uploaded)} / {formatBytes(item.downloaded)}
                    </TD>
                    <TD className="font-mono text-2xs">{item.ip ?? "—"}</TD>
                  </TR>
                ))}
              </TBody>
            </DataTable>
          )}
        </Panel>
      </div>
    </>
  );
}
