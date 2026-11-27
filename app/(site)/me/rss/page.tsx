import { redirect } from "next/navigation";
import Link from "next/link";
import type { RssResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { RssCopy } from "@/components/rss-copy";
import { Panel } from "@/components/ui/panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "RSS" };

/** RSS 支持的筛选参数；与浏览页同名，保证「RSS 使用与浏览页一致的筛选条件」。 */
const PASSTHROUGH = new Set([
  "section",
  "category",
  "cat",
  "promo",
  "q",
  "sort",
  "limit",
  "since",
  "until",
]);

function isPassthroughKey(key: string): boolean {
  return PASSTHROUGH.has(key) || /^field\.[a-z][a-z0-9_]{0,31}(\.(min|max))?$/.test(key);
}

export default async function RssPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/rss");

  const params = await searchParams;

  let rss: RssResponse;
  try {
    rss = await serverFetch<RssResponse>("/api/v1/me/rss");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <Panel title="RSS 地址加载失败">
        <Notice tone="warn">{message}</Notice>
      </Panel>
    );
  }

  // 只透传受支持的筛选参数，其它一律丢弃（含 cursor）。
  const applied = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (!isPassthroughKey(key)) continue;
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string" && first.length > 0) applied.set(key, first);
  }

  const url = applied.size > 0 ? `${rss.url}&${applied.toString()}` : rss.url;
  const appliedLabels = [...applied.entries()].map(([key, value]) => `${key}=${value}`);

  return (
    <>
      <PageHeader
        title="RSS 订阅"
        description="把地址加入阅读器，即可按筛选条件获取最新种子。"
      />

      <Panel title="个人 RSS 地址" description="地址包含个人 passkey，请勿公开分享">
        {bootstrap.download_rules?.required && <Notice tone="warn" className="mb-4">RSS 当前会拒绝响应。<Link className="underline" href="/download-rules">先确认下载规则</Link>后再订阅。</Notice>}
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 rounded-sm bg-surface-2 px-2.5 py-2 text-xs leading-relaxed break-all">
            {url}
          </code>
          <RssCopy url={url} />
        </div>

        {appliedLabels.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-fg-1">已带上浏览页筛选：</p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {appliedLabels.map((label) => (
                <li
                  key={label}
                  className="rounded-pill border border-line bg-surface-2 px-2 py-0.5 text-2xs text-fg-1"
                >
                  {label}
                </li>
              ))}
            </ul>
            <Link className="mt-2 inline-block text-2xs text-accent hover:underline" href="/me/rss">
              清空筛选，使用默认订阅
            </Link>
          </div>
        )}

        <ul className="mt-4 grid gap-1.5 text-xs leading-relaxed text-fg-2">
          <li>· 可与浏览页使用相同筛选参数：section / category（或 cat）/ promo / q / sort / limit / field.*。</li>
          <li>· 数字字段额外支持 field.&lt;key&gt;.min 与 field.&lt;key&gt;.max 区间。</li>
          <li>· 浏览页点「用当前筛选订阅 RSS」会自动带上当前条件。</li>
          <li>· enclosure 使用短期签名的 downhash 下载，XML 中不会出现裸 passkey。</li>
          <li>· 响应为 RSS 2.0，带 private, no-store，避免被中间缓存。</li>
        </ul>
      </Panel>
    </>
  );
}
