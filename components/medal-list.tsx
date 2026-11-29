"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Award, Check } from "lucide-react";
import type { UserMedal, UserMedalsResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Badge } from "./ui/badge";
import { EmptyState } from "./ui/empty-state";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 我的勋章。
 *
 * 只有「佩戴中 + 未过期」的勋章参与魔力加成；页面把加乘数直接写出来，
 * 让用户知道戴哪几枚有实际收益，而不是只当装饰。
 */
export function MedalList({ initial }: { initial: UserMedalsResponse }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const now = Date.now();

  async function toggle(item: UserMedal) {
    setBusy(item.medal.slug);
    setError(null);
    try {
      const result = await apiFetch<{ worn_count: number; max_wear: number }>(
        "/api/v1/me/medals/wear",
        {
          method: "PUT",
          body: JSON.stringify({ medal_slug: item.medal.slug, worn: !item.worn }),
        },
      );
      setData((previous) => ({
        ...previous,
        worn_count: result.worn_count,
        items: previous.items.map((entry) =>
          entry.medal.slug === item.medal.slug ? { ...entry, worn: !entry.worn } : entry,
        ),
      }));
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(
          caught.code === "wear_limit_reached"
            ? `最多同时佩戴 ${String(data.max_wear)} 枚，请先取消一枚。`
            : caught.code === "medal_expired"
              ? "该勋章已过期，无法佩戴。"
              : caught.message,
        );
      } else {
        setError("操作失败，请稍后重试");
      }
    } finally {
      setBusy(null);
    }
  }

  // 只显示启用中的勋章；停用的仍保留记录但不展示。
  const items = data.items.filter((item) => item.medal.bonus_multiplier > 0);
  const activeMultiplier = items
    .filter((item) => item.worn && (item.expires_at === null || item.expires_at > now))
    .reduce((product, item) => product * item.medal.bonus_multiplier, 1);

  return (
    <Panel
      title="我的勋章"
      description="只有佩戴中的勋章计入魔力加成；加成按乘数相乘"
      right={
        <span className="text-2xs text-fg-2">
          佩戴 <b className="text-fg-0">{data.worn_count}</b> / {data.max_wear}
        </span>
      }
    >
      {error && <Notice tone="warn" className="mb-3">{error}</Notice>}

      {activeMultiplier > 1 && (
        <Notice tone="info" className="mb-3">
          当前勋章加成：魔力产出 ×{activeMultiplier.toFixed(2)}
        </Notice>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<Award className="size-5" />}
          title="还没有勋章"
          description="站务发放后会出现在这里。"
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {items.map((item) => {
            const expired = item.expires_at !== null && item.expires_at <= now;
            const canWear = !expired && item.medal.enabled;
            return (
              <li
                key={item.medal.slug}
                className={cn(
                  "grid gap-2 rounded-md border p-3 transition-colors",
                  item.worn && !expired
                    ? "border-accent/40 bg-accent/8"
                    : "border-line bg-surface-1",
                  expired && "opacity-60",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-pill text-sm"
                    style={{
                      backgroundColor: item.medal.color ?? "var(--color-surface-2)",
                      color: "var(--color-accent-ink)",
                    }}
                  >
                    <Award className="size-3.5" />
                  </span>
                  <b className="text-sm font-semibold">{item.medal.name}</b>
                  {item.medal.bonus_multiplier > 1 && (
                    <Badge tone="accent" mono>
                      ×{item.medal.bonus_multiplier.toFixed(2)}
                    </Badge>
                  )}
                  {expired && <Badge tone="muted">已过期</Badge>}
                  {item.worn && !expired && (
                    <Badge tone="ok">
                      <Check className="size-3" />
                      佩戴中
                    </Badge>
                  )}
                </div>

                {item.medal.description && (
                  <p className="text-xs leading-relaxed text-fg-1">{item.medal.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-2xs text-fg-2">
                  <span>获得 {formatDate(item.granted_at)}</span>
                  <span>
                    {item.expires_at === null ? "永久" : `到期 ${formatDate(item.expires_at)}`}
                  </span>
                  {canWear && (
                    <button
                      type="button"
                      disabled={busy === item.medal.slug}
                      onClick={() => void toggle(item)}
                      className="ml-auto text-accent hover:underline disabled:opacity-50"
                    >
                      {busy === item.medal.slug
                        ? "处理中…"
                        : item.worn
                          ? "取消佩戴"
                          : "佩戴"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
