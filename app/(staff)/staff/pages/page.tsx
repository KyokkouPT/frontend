import { notFound, redirect } from "next/navigation";
import type { StaffPagesResponse } from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { StaffPageEditor } from "@/components/staff-page-editor";

export const dynamic = "force-dynamic";

export const metadata = { title: "自定义页面" };

export default async function StaffPagesPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/pages");
  if (!bootstrap.permissions.includes("staff.pages")) notFound();

  let data: StaffPagesResponse;
  try {
    data = await serverFetch<StaffPagesResponse>("/api/v1/staff/pages");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <>
        <PageHeader title="自定义页面" />
        <Panel title="加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="自定义页面"
        description="用 Markdown 写静态页（玩法说明、FAQ、捐赠说明），地址固定为 /p/<slug>。"
      />
      <StaffPageEditor initial={data} />
    </>
  );
}
