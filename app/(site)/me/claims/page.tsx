import Link from "next/link";
import { redirect } from "next/navigation";
import type { ClaimsResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { ClaimsList } from "@/components/claims-list";

export const dynamic = "force-dynamic";

export const metadata = { title: "我的认领" };

export default async function MyClaimsPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/claims");

  let data: ClaimsResponse;
  try {
    data = await serverFetch<ClaimsResponse>("/api/v1/me/claims");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="我的认领" />
        <Panel title="加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="我的认领"
        description={
          data.policy.enabled
            ? `认领有效期内需做种满 ${String(data.policy.standard_seed_hours)} 小时，或上传满 ${String(data.policy.standard_uploaded_times)} 倍种子体积。`
            : "站点当前未开启认领。"
        }
      />
      {!data.policy.enabled && (
        <Notice tone="info">
          认领功能已关闭；已有记录仍可查看。规则见
          <Link href="/rules" className="mx-1 text-accent underline decoration-dotted">
            规则页
          </Link>
          。
        </Notice>
      )}
      <ClaimsList initial={data} />
    </>
  );
}
