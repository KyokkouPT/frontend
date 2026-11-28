"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Check } from "lucide-react";
import type { CheckinResponse, CheckinStatus } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { formatBonus } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "./ui/button";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 签到卡片。
 *
 * 展示：今日状态、连续天数、今日/明日奖励、最近 30 天日历。
 * 日历按后端给的基准时区日期串渲染，前端不做时区换算 —— 避免两边算出
 * 不同的「今天」。
 */
export function CheckinCard({ initial }: { initial: CheckinStatus }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!status.enabled) return null;

  async function checkin() {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiPost<CheckinResponse>("/api/v1/me/checkin", {});
      setNotice(
        result.streak_bonus > 0
          ? `签到成功：+${formatBonus(result.reward + result.streak_bonus)}（含连续 ${String(result.streak)} 天阶梯奖励 ${formatBonus(result.streak_bonus)}）`
          : `签到成功：+${formatBonus(result.reward)}，已连续 ${String(result.streak)} 天`,
      );
      const refreshed = await apiFetch<CheckinStatus>("/api/v1/me/checkin");
      setStatus(refreshed);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(
          caught.code === "already_checked_in" ? "今天已经签到过了。" : caught.message,
        );
      } else {
        setError("签到失败，请稍后重试");
      }
    } finally {
      setPending(false);
    }
  }

  const checkedDays = new Set(status.recent_days.map((item) => item.date));

  return (
    <Panel
      title="每日签到"
      description="连续签到奖励递增，断签后从首日重新计算"
      right={
        <span className="text-2xs text-fg-2">
          连续 <b className="text-fg-0">{status.streak}</b> 天
        </span>
      }
    >
      {error && <Notice tone="warn" className="mb-3">{error}</Notice>}
      {notice && <Notice tone="info" className="mb-3">{notice}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        {status.checked_in_today ? (
          <span className="inline-flex h-10 items-center gap-1.5 rounded-sm border border-ok/40 bg-ok/12 px-4 text-sm font-medium text-ok">
            <Check className="size-4" />
            今日已签到 +{formatBonus(status.today_reward)}
          </span>
        ) : (
          <Button variant="primary" size="lg" disabled={pending} onClick={() => void checkin()}>
            <CalendarCheck className="size-4" />
            {pending ? "签到中…" : `签到领 ${formatBonus(status.today_reward)}`}
          </Button>
        )}
        <p className="text-xs text-fg-2">
          明天签到可得 <b className="text-fg-1">{formatBonus(status.next_reward)}</b>
        </p>
      </div>

      <div className="mt-4 grid gap-2">
        <p className="text-2xs tracking-[0.06em] text-fg-2 uppercase">最近 30 天</p>
        <div className="flex flex-wrap gap-1">
          {buildRecentDays(status).map((day) => {
            const checked = checkedDays.has(day);
            return (
              <span
                key={day}
                title={day}
                className={cn(
                  "grid size-6 place-items-center rounded-[4px] text-[10px] font-mono",
                  checked
                    ? "bg-accent/18 text-accent"
                    : "border border-line bg-surface-2 text-fg-2",
                )}
              >
                {day.slice(-2)}
              </span>
            );
          })}
        </div>
      </div>

      {status.makeup.available && (
        <p className="mt-3 text-2xs text-fg-2">
          补签已开启：每个缺签日需 {formatBonus(status.makeup.price)} 魔力值，可在下方「补签」中操作。
        </p>
      )}
    </Panel>
  );
}

/** 生成最近 30 天的日期串（含今天），按升序。 */
function buildRecentDays(status: CheckinStatus): string[] {
  const today = status.recent_days.at(-1)?.date;
  const base = today ?? new Date().toISOString().slice(0, 10);
  const [year, month, date] = base.split("-").map(Number);
  const end = Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1);

  return Array.from({ length: 30 }, (_, index) => {
    const shifted = new Date(end - (29 - index) * 86_400_000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
    const d = String(shifted.getUTCDate()).padStart(2, "0");
    return `${String(y)}-${m}-${d}`;
  });
}
