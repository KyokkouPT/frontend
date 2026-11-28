import { redirect } from "next/navigation";
import type { BonusResponse, CheckinStatus, RedemptionsResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { BonusShop } from "@/components/bonus-shop";
import { CheckinCard } from "@/components/checkin-card";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { StatCard } from "@/components/ui/stat";
import { formatBonus, formatDate, formatNumber, formatRelativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";
// 余额与签到状态必须每次实时取：Next 的 dev 模式会对 RSC 结果做内存缓存，
// 签到后立刻刷新会看到旧状态。noStore() 明确告诉 Next 这份数据不可缓存。
export const fetchCache = "force-no-store";

export const metadata = { title: "魔力值" };

function paramSummary(type: string, params: Record<string, unknown>): string {
  if (type === "gift_bonus") return `→ ${String(params.recipient ?? "")}${params.message ? `：${String(params.message)}` : ""}`;
  if (type === "title_set") return String(params.title ?? "");
  if (type === "username_change") return String(params.username ?? "");
  if (typeof params.error === "string") return `${params.error}：${String(params.message ?? "")}`;
  return "";
}

export default async function BonusPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/bonus");

  let bonus: BonusResponse;
  let redemptions: RedemptionsResponse;
  let checkin: CheckinStatus | null = null;
  try {
    [bonus, redemptions] = await Promise.all([
      serverFetch<BonusResponse>("/api/v1/me/bonus"),
      serverFetch<RedemptionsResponse>("/api/v1/me/redemptions"),
    ]);
    // 签到是可选模块：关闭时接口仍 200，但 enabled=false，这里不阻塞主流程。
    checkin = await serverFetch<CheckinStatus>("/api/v1/me/checkin");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <Panel title="魔力值加载失败">
        <Notice tone="warn">{message}</Notice>
      </Panel>
    );
  }

  const frozen = bonus.frozen_until !== null && bonus.frozen_until > Date.now();

  return (
    <>
      <PageHeader
        title="魔力值"
        count={formatBonus(bonus.balance)}
        description="商店由拥有 staff.bonus_shop 的管理员配置；每次余额变化都会写入账本。"
      />

      {frozen && (
        <Notice tone="warn" className="mb-4">
          收益冻结至 {formatDate(bonus.frozen_until ?? Date.now())}：冻结期间产出为 0，兑换会返回 403。
        </Notice>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="当前余额" value={formatBonus(bonus.balance)} tone="accent" />
        <StatCard
          label="每小时产出"
          value={formatBonus(bonus.yield_per_hour)}
          sub="按做种数与体积计算"
          tone={frozen ? "warn" : "default"}
        />
        <StatCard label="在售商品" value={formatNumber(bonus.items.length)} sub="兑换与回收" />
        <StatCard label="兑换记录" value={formatNumber(redemptions.items.length)} sub="最近 50 条" />
      </div>

      <div className="grid gap-6">
        {checkin?.enabled && <CheckinCard initial={checkin} />}

        <Panel title="魔力值商店" description="余额不足或资源不足时按钮不可用；兑换成功后自动刷新。">
          <BonusShop items={bonus.items} frozen={frozen} balance={bonus.balance} />
        </Panel>

        <Panel title="我的兑换记录" description="成功与失败都会保留；失败不扣资源" flush>
          {redemptions.items.length === 0 ? (
            <p className="p-4 text-sm text-fg-2">还没有兑换记录。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-fg-2">
                    <th className="px-4 py-2.5 font-medium">时间</th>
                    <th className="px-3 py-2.5 font-medium">商品</th>
                    <th className="px-3 py-2.5 font-medium">类型</th>
                    <th className="px-3 py-2.5 font-medium">参数</th>
                    <th className="px-3 py-2.5 text-right font-medium">魔力</th>
                    <th className="px-4 py-2.5 font-medium">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {redemptions.items.map((entry) => (
                    <tr key={entry.id} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-2.5 text-xs text-fg-2">
                        {formatRelativeTime(entry.created_at)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">{entry.item_key ?? entry.item_id}</td>
                      <td className="px-3 py-2.5 text-xs">{entry.type}</td>
                      <td className="max-w-[280px] truncate px-3 py-2.5 text-xs text-fg-2">
                        {paramSummary(entry.type, entry.params) || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">
                        {formatBonus(entry.price)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={entry.status === "failed" ? "danger" : "ok"}>
                          {entry.status === "failed" ? "失败" : "完成"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="魔力账本" description="每次余额变化都有记录" flush>
          {bonus.ledger.length === 0 ? (
            <p className="p-4 text-sm text-fg-2">还没有账本记录。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-fg-2">
                    <th className="px-4 py-2.5 font-medium">时间</th>
                    <th className="px-3 py-2.5 font-medium">类型</th>
                    <th className="px-3 py-2.5 text-right font-medium">变动</th>
                    <th className="px-3 py-2.5 text-right font-medium">余额</th>
                    <th className="px-4 py-2.5 font-medium">说明</th>
                  </tr>
                </thead>
                <tbody>
                  {bonus.ledger.map((entry) => (
                    <tr key={entry.id} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-2.5 text-xs text-fg-2">
                        {formatRelativeTime(entry.created_at)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">{entry.kind}</td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono text-xs ${
                          entry.delta < 0 ? "text-danger" : "text-ok"
                        }`}
                      >
                        {entry.delta > 0 ? "+" : ""}
                        {formatBonus(entry.delta)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">
                        {formatBonus(entry.balance_after)}
                      </td>
                      <td className="max-w-[320px] truncate px-4 py-2.5 text-xs text-fg-2">
                        {entry.note ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
