import { notFound, redirect } from "next/navigation";
import type { PaymentPolicyResponse, StaffDonationListResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { DonationAdmin } from "@/components/donation-admin";

export const dynamic = "force-dynamic";

export const metadata = { title: "捐赠管理" };

export default async function StaffDonationsPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/donations");
  if (!bootstrap.permissions.includes("staff.settings")) notFound();

  let donations: StaffDonationListResponse;
  let policy: PaymentPolicyResponse;
  try {
    [donations, policy] = await Promise.all([
      serverFetch<StaffDonationListResponse>("/api/v1/staff/donations"),
      serverFetch<PaymentPolicyResponse>("/api/v1/staff/payment-settings"),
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
        <PageHeader title="捐赠管理" />
        <Panel title="数据加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="捐赠管理"
        description="捐赠意向与人工记账；支付网关接口已预留，当前默认人工确认。"
      />
      <DonationAdmin initial={donations} initialPolicy={policy} />
    </>
  );
}
