import { notFound, redirect } from "next/navigation";
import type { MedalPolicyResponse, MedalsResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { MedalAdmin } from "@/components/medal-admin";

export const dynamic = "force-dynamic";

export const metadata = { title: "勋章管理" };

export default async function StaffMedalsPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/medals");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let policy: MedalPolicyResponse;
  let medals: MedalsResponse;
  try {
    [policy, medals] = await Promise.all([
      serverFetch<MedalPolicyResponse>("/api/v1/staff/medal-policy"),
      serverFetch<MedalsResponse>("/api/v1/staff/medals"),
    ]);
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="勋章管理" />
        <Panel title="数据加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="勋章管理"
        description="定义、发放与佩戴上限；默认关闭，关闭时所有加成不生效。"
      />
      <MedalAdmin initialPolicy={policy} initialMedals={medals.items} />
    </>
  );
}
