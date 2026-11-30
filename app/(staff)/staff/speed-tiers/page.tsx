import { notFound, redirect } from "next/navigation";
import type { SpeedTiersResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { SpeedTiersAdmin } from "@/components/speed-tiers-admin";

export const dynamic = "force-dynamic";

export const metadata = { title: "速度档" };

export default async function StaffSpeedTiersPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/speed-tiers");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let data: SpeedTiersResponse;
  try {
    data = await serverFetch<SpeedTiersResponse>("/api/v1/staff/speed-tiers");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="速度档" />
        <Panel title="加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="速度档"
        description="用户自报带宽档位的选项表；只用于展示与统计，不做限速。"
      />
      <SpeedTiersAdmin initial={data} />
    </>
  );
}
