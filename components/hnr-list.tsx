import Link from "next/link";
import type { MyHnrResponse } from "@kyokkou/contracts";
import { formatDateTime, formatDuration } from "@/lib/format";
import { Badge, type BadgeTone } from "./ui/badge";
import { EmptyState } from "./ui/empty-state";
import { Panel } from "./ui/panel";
import { DataTable, TBody, TD, TH, THead, TR } from "./ui/data-table";

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  inspecting: { label: "考察中", tone: "accent" },
  unreached: { label: "未达标", tone: "danger" },
  reached: { label: "已达标", tone: "ok" },
  pardoned: { label: "已豁免", tone: "muted" },
  voided: { label: "已作废", tone: "muted" },
};

function progress(seeded: number, required: number): number {
  if (required <= 0) return 100;
  return Math.min(100, Math.round((seeded / required) * 100));
}

/** 我的 H&R 列表。只读；消除要用魔力值商店的消除卡，不在这里扣。 */
export function HnrList({ data }: { data: MyHnrResponse }) {
  const active = data.items.filter(
    (item) => item.status === "inspecting" || item.status === "unreached",
  );

  return (
    <div className="grid gap-4">
      {active.length > 0 && (
        <Panel title={`待处理 ${String(data.active_count)} 条`}>
          <p className="text-sm text-fg-1">
            继续做种直到进度满即可自动达标；无法继续做种时可在
            <Link href="/me/bonus" className="mx-1 text-accent underline decoration-dotted">
              魔力值商店
            </Link>
            用消除卡清除。
          </p>
        </Panel>
      )}

      <Panel title="全部记录">
        {data.items.length === 0 ? (
          <EmptyState
            title="暂无 H&R 记录"
            description="下载量达到分区阈值后才会产生记录；正常做种达标不会留下未达标记录。"
          />
        ) : (
          <DataTable minWidth="760px">
            <THead>
              <TR>
                <TH>种子</TH>
                <TH>状态</TH>
                <TH>进度</TH>
                <TH>应做种</TH>
                <TH>截止</TH>
              </TR>
            </THead>
            <TBody>
              {data.items.map((item) => {
                const status = STATUS[item.status] ?? { label: item.status, tone: "default" as BadgeTone };
                const percent = progress(item.seeded_seconds, item.required_seconds);
                return (
                  <TR key={item.id}>
                    <TD>
                      <Link
                        href={`/torrents/${String(item.torrent_id)}`}
                        className="text-fg-0 underline decoration-dotted hover:text-accent"
                      >
                        {item.torrent_name}
                      </Link>
                    </TD>
                    <TD>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
                          <div
                            className={
                              item.status === "unreached"
                                ? "h-full rounded-full bg-danger"
                                : "h-full rounded-full bg-accent"
                            }
                            style={{ width: `${String(percent)}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-fg-2">
                          {formatDuration(item.seeded_seconds)} / {formatDuration(item.required_seconds)}
                        </span>
                      </div>
                    </TD>
                    <TD className="font-mono text-xs text-fg-1">
                      {formatDuration(item.required_seconds)}
                    </TD>
                    <TD className="text-xs text-fg-2">
                      {item.resolved_at !== null ? formatDateTime(item.resolved_at) : formatDateTime(item.deadline_at)}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </DataTable>
        )}
      </Panel>
    </div>
  );
}
