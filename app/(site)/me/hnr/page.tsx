import type { MyHnrResponse } from "@kyokkou/contracts";
import { serverFetch } from "@/lib/api/server";
import { PageHeader } from "@/components/page-header";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/ui/panel";
import { HnrList } from "@/components/hnr-list";

export const dynamic = "force-dynamic";

export const metadata = { title: "H&R 记录" };

/**
 * 我的 H&R。
 *
 * 用户必须能自己看到"哪颗种子、差多少、什么时候到期"，
 * 否则未达标通知发出来也是无效信息。
 */
export default async function MyHnrPage() {
  let data: MyHnrResponse | null = null;
  let error: string | null = null;

  try {
    data = await serverFetch<MyHnrResponse>("/api/v1/me/hnr");
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "无法连接后端";
  }

  return (
    <>
      <PageHeader
        title="H&R 记录"
        description="下载达到阈值后需在考察期内完成规定做种时长；未达标的记录会影响账号。"
      />
      {error !== null ? (
        <Panel title="加载失败">
          <Notice tone="warn">{error}</Notice>
        </Panel>
      ) : (
        <HnrList data={data!} />
      )}
    </>
  );
}
