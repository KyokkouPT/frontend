import { notFound } from "next/navigation";
import type { PageDetail } from "@kyokkou/contracts";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * 自定义页面。
 *
 * 后端对「草稿 / 等级不够」一律返回 404，所以这里直接 `notFound()`，
 * 不做"你没权限"的区分 —— 那会泄露草稿的存在。
 */
export default async function CustomPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  let page: PageDetail;
  try {
    page = await serverFetch<PageDetail>(`/api/v1/pages/${encodeURIComponent(slug)}`);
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
        <PageHeader title="页面" />
        <Panel title="页面加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader title={page.title} description={`更新于 ${formatDateTime(page.updated_at)}`} />
      <Panel>
        <Markdown>{page.body}</Markdown>
      </Panel>
    </>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const page = await serverFetch<PageDetail>(`/api/v1/pages/${encodeURIComponent(slug)}`);
    return { title: page.title };
  } catch {
    // 取不到就用通用标题，不阻塞渲染。
    return { title: "页面" };
  }
}
