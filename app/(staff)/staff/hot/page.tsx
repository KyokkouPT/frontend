import { notFound, redirect } from "next/navigation";
import type { HotPolicyResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { HotPolicyPanel } from "@/components/hot-policy-panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "热门设置" };

export default async function StaffHotPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/hot");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let data: HotPolicyResponse;
  let hotCount = 0;
  try {
    // 首页 hot 列表就是「当前被标记的热门」，直接数长度，避免多开接口。
    const [policy, home] = await Promise.all([
      serverFetch<HotPolicyResponse>("/api/v1/staff/hot-policy"),
      serverFetch<{ hot: unknown[] }>("/api/v1/home"),
    ]);
    data = policy;
    hotCount = home.hot.length;
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="热门设置" />
        <Panel title="策略加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="热门设置"
        description="按活跃度自动标记热门种子；默认关闭，人工标记不会被自动覆盖。"
      />
      <HotPolicyPanel initial={data} hotCount={hotCount} />
    </>
  );
}
