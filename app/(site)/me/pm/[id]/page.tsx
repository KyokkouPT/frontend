import { notFound, redirect } from "next/navigation";
import type { PmConversationResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { Breadcrumbs, PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { PmConversation } from "@/components/pm-conversation";

export const dynamic = "force-dynamic";

export default async function PmThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect(`/login?next=/me/pm/${encodeURIComponent(id)}`);

  let data: PmConversationResponse;
  try {
    data = await serverFetch<PmConversationResponse>(`/api/v1/me/pm/${encodeURIComponent(id)}`);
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
        <PageHeader title="私信" />
        <Panel title="会话加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "首页", href: "/" },
          { label: "私信", href: "/me/pm" },
          { label: data.thread.peer_name },
        ]}
      />
      <PageHeader title="私信" description={`与 ${data.thread.peer_name} 的会话`} />
      <PmConversation initial={data} />
    </>
  );
}
