import { notFound, redirect } from "next/navigation";
import type { PromoPolicyResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { PromoPolicyPanel } from "@/components/promo-policy-panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "促销设置" };

export default async function StaffPromoPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/promo");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let data: PromoPolicyResponse;
  try {
    data = await serverFetch<PromoPolicyResponse>("/api/v1/staff/promo-policy");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="促销设置" />
        <Panel title="策略加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="促销设置"
        description="全站与单种促销、叠加规则、到期转换与自动促销；默认全部关闭。"
      />
      <PromoPolicyPanel initial={data} />
    </>
  );
}
