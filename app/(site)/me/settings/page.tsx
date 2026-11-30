import { redirect } from "next/navigation";
import type {
  MeSettingsResponse,
  MySpeedResponse,
  PreferencesResponse,
  AccountParkingResponse,
  UserMedalsResponse,
} from "@kyokkou/contracts";
import { AccountParking } from "@/components/account-parking";
import { MedalList } from "@/components/medal-list";
import { getBootstrap } from "@/lib/bootstrap";
import { ServerFetchError, serverFetch } from "@/lib/api/server";
import { AccountPanel, PreferencesPanel } from "@/components/settings-panels";
import { SpeedPanel } from "@/components/speed-panel";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/ui/panel";

export const dynamic = "force-dynamic";

export const metadata = { title: "账号设置" };

export default async function SettingsPage() {
  const bootstrap = await getBootstrap();
  if (!bootstrap?.me) redirect("/login?next=/me/settings");

  let settings: MeSettingsResponse;
  let preferences: PreferencesResponse;
  let parking: AccountParkingResponse;
  let medals: UserMedalsResponse | null = null;
  let speed: MySpeedResponse | null = null;
  try {
    [settings, preferences, parking] = await Promise.all([
      serverFetch<MeSettingsResponse>("/api/v1/me/settings"),
      serverFetch<PreferencesResponse>("/api/v1/me/preferences"),
      serverFetch<AccountParkingResponse>("/api/v1/me/lifecycle"),
    ]);
    // 勋章是可选模块：关闭时接口仍 200 但 max_wear=0、列表为空。
    medals = await serverFetch<UserMedalsResponse>("/api/v1/me/medals");
    speed = await serverFetch<MySpeedResponse>("/api/v1/me/speed");
  } catch (error) {
    const message =
      error instanceof ServerFetchError
        ? `后端返回 ${String(error.status)}：${error.message}`
        : error instanceof Error
          ? error.message
          : "无法连接后端";
    return (
      <Panel title="账号设置加载失败">
        <Notice tone="warn">{message}</Notice>
      </Panel>
    );
  }

  return (
    <>
      <PageHeader
        title="账号设置"
        description="管理密码、邮箱、两步验证、passkey、通知与隐私。"
      />
      <div className="grid gap-6">
        <AccountPanel settings={settings} />
        <AccountParking initial={parking} />
        {medals && medals.max_wear > 0 && <MedalList initial={medals} />}
        {speed && <SpeedPanel initial={speed} />}
        <PreferencesPanel initial={preferences} />
      </div>
    </>
  );
}
