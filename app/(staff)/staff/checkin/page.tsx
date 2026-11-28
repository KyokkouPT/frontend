import { notFound, redirect } from "next/navigation";
import type { CheckinPolicyResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { CheckinPolicyPanel } from "@/components/checkin-policy-panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "签到设置" };

export default async function StaffCheckinPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/checkin");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let data: CheckinPolicyResponse;
  try {
    data = await serverFetch<CheckinPolicyResponse>("/api/v1/staff/checkin-policy");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="签到设置" />
        <Panel title="策略加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="签到设置"
        description="每日签到与连续奖励；默认关闭，关闭时用户看不到入口。"
      />
      <CheckinPolicyPanel initial={data} />
    </>
  );
}
