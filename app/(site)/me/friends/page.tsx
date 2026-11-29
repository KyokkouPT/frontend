import { redirect } from "next/navigation";
import type { FriendsResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { FriendsPanel } from "@/components/friends-panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "好友" };

export default async function FriendsPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/friends");

  let data: FriendsResponse;
  try {
    data = await serverFetch<FriendsResponse>("/api/v1/me/friends");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="好友" />
        <Panel title="好友列表加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="好友"
        count={`${String(data.friends.length)} 位`}
        description="好友申请、好友列表与黑名单；屏蔽会同时解除好友关系。"
      />
      <FriendsPanel initial={data} />
    </>
  );
}
