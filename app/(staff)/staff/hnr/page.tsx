import { notFound, redirect } from "next/navigation";
import type {
  ClassesResponse,
  HnrObligationsResponse,
  HnrPoliciesResponse,
  Section,
} from "@kyokkou/contracts";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { HnrAdminPanel } from "@/components/hnr-admin-panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "H&R 管理" };

/**
 * H&R 站务页。
 *
 * 策略保存需要 `staff.settings`（后端强制）；这里的入口用 `staff.users`，
 * 因为豁免是用户管理动作。只读站务进来看到列表但保存会被后端拒绝 ——
 * 所以策略区的保存按钮用 bootstrap 权限决定是否渲染。
 */
export default async function StaffHnrPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/staff/hnr");
  if (!bootstrap.permissions.includes("staff.users")) notFound();

  const canEditPolicy = bootstrap.permissions.includes("staff.settings");

  let policies: HnrPoliciesResponse;
  let obligations: HnrObligationsResponse;
  let classes: ClassesResponse;
  try {
    [policies, obligations, classes] = await Promise.all([
      serverFetch<HnrPoliciesResponse>("/api/v1/staff/hnr/policies"),
      serverFetch<HnrObligationsResponse>("/api/v1/staff/hnr/obligations?limit=50"),
      serverFetch<ClassesResponse>("/api/v1/staff/users/classes"),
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
        <PageHeader title="H&R 管理" />
        <Panel title="加载失败">
          <Notice tone="warn">{message}</Notice>
        </Panel>
      </>
    );
  }

  const sections = (bootstrap.sections ?? []).map((section: Section) => ({
    slug: section.slug,
    name: section.name,
  }));

  return (
    <>
      <PageHeader
        title="H&R 管理"
        description="下载达标后要求规定做种时长；这里配置策略、查看义务并处理豁免。"
      />
      {!canEditPolicy && (
        <Notice tone="info">你只有用户管理权限：可以查看与豁免，保存策略需要「站点设置」权限。</Notice>
      )}
      <HnrAdminPanel
        policies={policies}
        initialObligations={obligations}
        sections={sections}
        classes={classes.items.map((item) => ({
          slug: item.slug,
          name: item.name,
          exemptHr: item.exempt_hr,
        }))}
        canEditPolicy={canEditPolicy}
        globalEnabled={policies.global_enabled}
        allowNewPolicies={policies.allow_new_policies}
      />
    </>
  );
}
