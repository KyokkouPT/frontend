import { redirect } from "next/navigation";
import type { PmThreadsResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { PmInbox } from "@/components/pm-inbox";

export const dynamic = "force-dynamic";

export const metadata = { title: "私信" };

export default async function PmPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}) {
  const { to } = await searchParams;
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/pm");

  let data: PmThreadsResponse;
  try {
    data = await serverFetch<PmThreadsResponse>("/api/v1/me/pm");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="私信" />
        <Panel title="私信加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="私信"
        description="一对一私信；删除只在你这边隐藏，对方仍能看到。"
      />
      <PmInbox initial={data} presetTo={to ?? ""} />
    </>
  );
}
