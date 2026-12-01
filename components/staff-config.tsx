"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { StaffSectionItem, StaffSettings, StaffSettingsResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? (error.fields?.[0]?.message ?? error.message) : fallback;
}

export function SettingsEditor({ initial }: { initial: StaffSettings }) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [emailAllowDomains, setEmailAllowDomains] = useState((initial.registration.email_allow_domains ?? []).join("\n"));
  const [emailDenyDomains, setEmailDenyDomains] = useState((initial.registration.email_deny_domains ?? []).join("\n"));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function patch<K extends keyof StaffSettings>(group: K, values: Partial<StaffSettings[K]>) {
    setSettings((previous) => ({ ...previous, [group]: { ...previous[group], ...values } }));
  }

  async function save() {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await apiFetch<StaffSettingsResponse>("/api/v1/staff/settings", {
        method: "PUT",
        body: JSON.stringify({
          site: settings.site,
          registration: { ...settings.registration,
            email_allow_domains: emailAllowDomains.split(/[\s,;]+/).map((value) => value.toLowerCase()).filter(Boolean),
            email_deny_domains: emailDenyDomains.split(/[\s,;]+/).map((value) => value.toLowerCase()).filter(Boolean),
          },
          password_reset: settings.password_reset,
          tracker: settings.tracker,
          hnr: settings.hnr,
          uploads: settings.uploads,
          claims: settings.claims,
        }),
      });
      setSettings(result.settings);
      setMessage("设置已保存");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "保存失败"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-6">
      {error && <Notice tone="warn">{error}</Notice>}
      {message && <Notice tone="info">{message}</Notice>}

      <Panel title="站点" description="站点名/副标题/语言；保存后 bootstrap 与页脚同步">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="站点名" htmlFor="site-name">
            <Input
              id="site-name"
              value={settings.site.name}
              onChange={(event) => patch("site", { name: event.target.value })}
            />
          </Field>
          <Field label="副标题" htmlFor="site-tagline">
            <Input
              id="site-tagline"
              value={settings.site.tagline}
              onChange={(event) => patch("site", { tagline: event.target.value })}
            />
          </Field>
          <Field label="语言" htmlFor="site-locale">
            <Input
              id="site-locale"
              value={settings.site.locale}
              onChange={(event) => patch("site", { locale: event.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={settings.site.allow_guest_access}
              onChange={(event) =>
                patch("site", { allow_guest_access: event.target.checked })
              }
              className="size-4 accent-accent"
            />
            允许未登录用户访问站点页面
          </label>
          <Field
            label="站点规则 / FAQ / 版规（Markdown）"
            htmlFor="site-rules-markdown"
            className="sm:col-span-2"
            hint="显示在 /rules 页面顶部；支持标题、列表、链接、引用、代码块、表格"
          >
            <Textarea
              id="site-rules-markdown"
              value={settings.site.rules_markdown}
              rows={10}
              maxLength={20000}
              onChange={(event) => patch("site", { rules_markdown: event.target.value })}
            />
          </Field>
        </div>
      </Panel>

      <Panel title="注册">
        <div className="grid gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.registration.open}
              onChange={(event) => patch("registration", { open: event.target.checked })}
              className="size-4 accent-accent"
            />
            开放注册
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.registration.invite_registration_enabled}
              onChange={(event) =>
                patch("registration", { invite_registration_enabled: event.target.checked })
              }
              className="size-4 accent-accent"
            />
            允许邀请码注册
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.registration.invite_require_email}
              onChange={(event) =>
                patch("registration", { invite_require_email: event.target.checked })
              }
              className="size-4 accent-accent"
            />
            生成邀请码时要求填写预注册邮箱
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.registration.invite_require_username}
              onChange={(event) =>
                patch("registration", { invite_require_username: event.target.checked })
              }
              className="size-4 accent-accent"
            />
            生成邀请码时要求填写预注册用户名
          </label>
          <Field label="邀请有效期（小时）" htmlFor="registration-invite-ttl" hint="1–8760 小时，新生成的邀请码使用此期限。">
            <Input id="registration-invite-ttl" type="number" min={1} max={8760} required value={settings.registration.invite_ttl_hours}
              onChange={(event) => patch("registration", { invite_ttl_hours: Number(event.target.value) })} />
          </Field>
          <Field label="关闭注册时的提示" htmlFor="registration-closed" hint="支持 Markdown：标题、列表、链接、引用、代码块、表格">
            <Textarea
              id="registration-closed"
              value={settings.registration.closed_message}
              onChange={(event) => patch("registration", { closed_message: event.target.value })}
            />
          </Field>
          <Field
            label="注册验证方式"
            htmlFor="registration-verification"
            hint="email：注册后必须验证邮箱；admin：注册后等待管理员审核；automatic：注册即生效"
          >
            <Select
              id="registration-verification"
              value={settings.registration.verification}
              onChange={(event) =>
                patch("registration", {
                  verification: event.target.value as "email" | "admin" | "automatic",
                })
              }
            >
              <option value="automatic">automatic · 注册即生效</option>
              <option value="email">email · 邮箱验证</option>
              <option value="admin">admin · 管理员审核</option>
            </Select>
          </Field>
          {settings.registration.verification === "email" && (
            <Field
              label="验证链接有效期（小时）"
              htmlFor="registration-verification-ttl"
              hint="1–720；过期后可在验证页重新发送"
            >
              <Input
                id="registration-verification-ttl"
                type="number"
                min={1}
                max={720}
                value={String(settings.registration.verification_token_ttl_hours)}
                onChange={(event) =>
                  patch("registration", {
                    verification_token_ttl_hours: Number(event.target.value),
                  })
                }
              />
            </Field>
          )}
          <Field label="验证邮件重发冷却（分钟）" htmlFor="registration-verification-cooldown" hint="同一账号共享冷却，默认 15 分钟">
            <Input id="registration-verification-cooldown" type="number" min={1} max={1440}
              value={String(settings.registration.verification_cooldown_minutes)}
              onChange={(event) => patch("registration", { verification_cooldown_minutes: Number(event.target.value) })} />
          </Field>
          {([
            ["max_users", "用户总量上限", 100000000],
            ["max_accounts_per_ip", "同 IP 注册账号上限", 100000],
            ["pending_ttl_hours", "待确认注册有效期（小时）", 8760],
          ] as const).map(([key, label, max]) => (
            <Field key={key} label={label} htmlFor={`registration-${key}`} hint="0 表示不限制；邀请注册同样受限，不追溯已有账号">
              <Input id={`registration-${key}`} type="number" min={0} max={max}
                value={String(settings.registration[key] ?? 0)}
                onChange={(event) => patch("registration", { [key]: Number(event.target.value) })} />
            </Field>
          ))}
          <Field label="允许的邮箱域名" htmlFor="registration-email-allow" hint="每行一个；留空允许所有域名；*.example.com 仅匹配子域，国际域名使用 Punycode">
            <Textarea id="registration-email-allow" value={emailAllowDomains} onChange={(event) => setEmailAllowDomains(event.target.value)} />
          </Field>
          <Field label="禁止的邮箱域名" htmlFor="registration-email-deny" hint="每行一个；禁止名单优先于允许名单">
            <Textarea id="registration-email-deny" value={emailDenyDomains} onChange={(event) => setEmailDenyDomains(event.target.value)} />
          </Field>
          <Field
            label="关闭注册时点击注册"
            htmlFor="registration-closed-mode"
            hint="auto：无邀请码时显示提示，有邀请码时显示表单；form：无邀请码也显示表单；message：无邀请码只显示提示（有邀请码仍显示表单）"
          >
            <Select
              id="registration-closed-mode"
              value={settings.registration.closed_registration_mode}
              onChange={(event) =>
                patch("registration", {
                  closed_registration_mode: event.target.value as "auto" | "form" | "message",
                })
              }
            >
              <option value="auto">自动（按邀请注册设置）</option>
              <option value="form">显示注册表单</option>
              <option value="message">只显示关闭提示</option>
            </Select>
          </Field>
        </div>
      </Panel>

      <Panel
        title="密码找回"
        description="邮件重置链接、请求冷却与来源 IP 限额；修改后立即生效"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={settings.password_reset.enabled}
              onChange={(event) =>
                patch("password_reset", { enabled: event.target.checked })
              }
              className="size-4 accent-accent"
            />
            开放密码找回（需要已配置 SMTP）
          </label>
          <Field
            label="令牌有效期（分钟）"
            htmlFor="password-reset-ttl"
            hint="5–1440；过期后必须重新申请"
          >
            <Input
              id="password-reset-ttl"
              type="number"
              min={5}
              max={1440}
              value={String(settings.password_reset.token_ttl_minutes)}
              onChange={(event) =>
                patch("password_reset", { token_ttl_minutes: Number(event.target.value) })
              }
            />
          </Field>
          <Field
            label="同账号冷却（分钟）"
            htmlFor="password-reset-cooldown"
            hint="0 表示不限制；冷却期内重复请求仍返回成功，但不重复发信"
          >
            <Input
              id="password-reset-cooldown"
              type="number"
              min={0}
              max={1440}
              value={String(settings.password_reset.request_cooldown_minutes)}
              onChange={(event) =>
                patch("password_reset", {
                  request_cooldown_minutes: Number(event.target.value),
                })
              }
            />
          </Field>
          <Field
            label="同 IP 每小时上限"
            htmlFor="password-reset-ip-limit"
            hint="0 表示不限制；超过上限仍返回相同成功文案"
          >
            <Input
              id="password-reset-ip-limit"
              type="number"
              min={0}
              max={1000}
              value={String(settings.password_reset.max_requests_per_ip_per_hour)}
              onChange={(event) =>
                patch("password_reset", {
                  max_requests_per_ip_per_hour: Number(event.target.value),
                })
              }
            />
          </Field>
        </div>
      </Panel>

      <Panel title="Tracker">
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["announce_interval", "announce 间隔（秒）"],
              ["min_interval", "最小间隔（秒）"],
              ["peer_ttl", "peer TTL（秒）"],
              ["max_peers", "最大 peers"],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label} htmlFor={`tracker-${key}`}>
              <Input
                id={`tracker-${key}`}
                type="number"
                value={String(settings.tracker[key])}
                onChange={(event) =>
                  patch("tracker", { [key]: Number(event.target.value) } as Partial<StaffSettings["tracker"]>)
                }
              />
            </Field>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.tracker.allow_ipv6}
              onChange={(event) => patch("tracker", { allow_ipv6: event.target.checked })}
              className="size-4 accent-accent"
            />
            允许 IPv6
          </label>
        </div>
      </Panel>

      <Panel
        title="H&R"
        description="全站总开关；关闭后不再产生新义务，已有义务照常结算（不追溯）"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.hnr.enabled}
              onChange={(event) => patch("hnr", { enabled: event.target.checked })}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              启用 H&R
              <span className="block text-2xs text-fg-2">
                关闭后不会再给新下载记义务；正在考察中的记录仍会正常判定
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.hnr.allow_new_policies}
              onChange={(event) => patch("hnr", { allow_new_policies: event.target.checked })}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              允许在 H&R 管理里新建/修改策略
              <span className="block text-2xs text-fg-2">
                关闭后「H&R 管理」只读，防止误删兜底策略
              </span>
            </span>
          </label>
        </div>
      </Panel>

      <Panel
        title="种子认领"
        description="对无人做种的种子发起保种任务；默认关闭，开启后会按策略扣魔力"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.claims.enabled}
              onChange={(event) => patch("claims", { enabled: event.target.checked })}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              启用认领
              <span className="block text-2xs text-fg-2">关闭后用户看不到认领入口</span>
            </span>
          </label>
          <Field label="有效期（天）" htmlFor="claims-ttl" hint="到期未达标按未达标扣费">
            <Input
              id="claims-ttl"
              type="number"
              min={1}
              max={365}
              value={String(settings.claims.ttl_days)}
              onChange={(event) => patch("claims", { ttl_days: Number(event.target.value) })}
            />
          </Field>
          <Field label="达标做种小时数" htmlFor="claims-hours" hint="与上传量满足其一即可">
            <Input
              id="claims-hours"
              type="number"
              min={1}
              value={String(settings.claims.standard_seed_hours)}
              onChange={(event) =>
                patch("claims", { standard_seed_hours: Number(event.target.value) })
              }
            />
          </Field>
          <Field label="达标上传倍数" htmlFor="claims-times" hint="× 种子体积">
            <Input
              id="claims-times"
              type="number"
              min={0}
              step={0.5}
              value={String(settings.claims.standard_uploaded_times)}
              onChange={(event) =>
                patch("claims", { standard_uploaded_times: Number(event.target.value) })
              }
            />
          </Field>
          <Field label="每人同时认领上限" htmlFor="claims-user-max">
            <Input
              id="claims-user-max"
              type="number"
              min={1}
              value={String(settings.claims.max_per_user)}
              onChange={(event) => patch("claims", { max_per_user: Number(event.target.value) })}
            />
          </Field>
          <Field label="单种认领人数上限" htmlFor="claims-torrent-max">
            <Input
              id="claims-torrent-max"
              type="number"
              min={1}
              value={String(settings.claims.max_per_torrent)}
              onChange={(event) => patch("claims", { max_per_torrent: Number(event.target.value) })}
            />
          </Field>
          <Field label="放弃扣魔力" htmlFor="claims-giveup" hint="比到期未达标轻，鼓励尽早交还">
            <Input
              id="claims-giveup"
              type="number"
              min={0}
              value={String(settings.claims.give_up_deduct)}
              onChange={(event) => patch("claims", { give_up_deduct: Number(event.target.value) })}
            />
          </Field>
          <Field label="未达标扣魔力" htmlFor="claims-unreached">
            <Input
              id="claims-unreached"
              type="number"
              min={0}
              value={String(settings.claims.unreached_deduct)}
              onChange={(event) => patch("claims", { unreached_deduct: Number(event.target.value) })}
            />
          </Field>
        </div>
      </Panel>

      <Panel
        title="上传"
        description="统一的图片上传开关；关闭后只拦新上传，已上传的图片仍可访问"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.uploads.images_enabled}
              onChange={(event) => patch("uploads", { images_enabled: event.target.checked })}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              允许上传图片
              <span className="block text-2xs text-fg-2">
                关闭后自定义页面等处的「上传图片」入口会消失；已上传的图片照常显示
              </span>
            </span>
          </label>
          <Field
            label="每人 24 小时张数上限"
            htmlFor="uploads-daily"
            hint="0 = 不限制；滚动 24 小时窗口，不是自然日"
          >
            <Input
              id="uploads-daily"
              type="number"
              min={0}
              max={10000}
              value={String(settings.uploads.daily_image_count)}
              onChange={(event) => patch("uploads", { daily_image_count: Number(event.target.value) })}
            />
          </Field>
          <Field
            label="每人累计空间（MB）"
            htmlFor="uploads-total"
            hint="0 = 不限制；超出后该用户不能再传，已有图片不受影响"
          >
            <Input
              id="uploads-total"
              type="number"
              min={0}
              step={10}
              value={String(Math.round(settings.uploads.total_bytes_per_user / 1024 / 1024))}
              onChange={(event) => {
                const mb = Number(event.target.value);
                patch("uploads", {
                  total_bytes_per_user: Math.max(0, Math.round(mb * 1024 * 1024)),
                });
              }}
            />
          </Field>
          <Field
            label="单张图片上限（MB）"
            htmlFor="uploads-max"
            hint="最大 5 MB（受全局 multipart 限制）；默认 2 MB"
          >
            <Input
              id="uploads-max"
              type="number"
              min={0.02}
              max={5}
              step={0.5}
              value={String(settings.uploads.max_image_bytes / 1024 / 1024)}
              onChange={(event) => {
                const mb = Number(event.target.value);
                patch("uploads", {
                  max_image_bytes: Math.round(Math.max(16 * 1024, Math.min(5 * 1024 * 1024, mb * 1024 * 1024))),
                });
              }}
            />
          </Field>
        </div>
      </Panel>

      <div>
        <Button variant="primary" onClick={() => void save()} disabled={pending}>
          {pending ? "保存中…" : "保存全部设置"}
        </Button>
      </div>
    </div>
  );
}

export function SectionEditor({ initial }: { initial: StaffSectionItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");
  const [newMode, setNewMode] = useState("pre");
  const [newOrder, setNewOrder] = useState("0");
  const [newCharter, setNewCharter] = useState("");
  const [categoryInputs, setCategoryInputs] = useState<Record<string, { slug: string; name: string }>>(
    {},
  );

  function update(slug: string, values: Partial<StaffSectionItem>) {
    setItems((previous) =>
      previous.map((section) => (section.slug === slug ? { ...section, ...values } : section)),
    );
  }

  async function createSection() {
    setPending("create-section");
    setError(null);
    setMessage(null);
    try {
      await apiPost("/api/v1/staff/sections", {
        slug: newSlug.trim(),
        name: newName.trim(),
        review_mode: newMode,
        display_order: Number(newOrder) || 0,
        charter: newCharter.trim() || undefined,
      });
      setMessage(`已创建分区「${newName.trim()}」`);
      setNewSlug("");
      setNewName("");
      setNewCharter("");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "创建分区失败"));
    } finally {
      setPending(null);
    }
  }

  async function createCategory(section: StaffSectionItem) {
    const input = categoryInputs[section.slug] ?? { slug: "", name: "" };
    if (!input.slug.trim() || !input.name.trim()) {
      setError("请填写分类标识与名称");
      return;
    }

    setPending(`category-${section.slug}`);
    setError(null);
    setMessage(null);
    try {
      await apiPost("/api/v1/staff/categories", {
        section_slug: section.slug,
        slug: input.slug.trim(),
        name: input.name.trim(),
      });
      setMessage(`已为「${section.name}」添加分类「${input.name.trim()}」`);
      setCategoryInputs((previous) => ({
        ...previous,
        [section.slug]: { slug: "", name: "" },
      }));
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "添加分类失败"));
    } finally {
      setPending(null);
    }
  }

  async function save(section: StaffSectionItem) {
    setPending(section.slug);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/api/v1/staff/sections/${encodeURIComponent(section.slug)}`, {
        method: "PUT",
        body: JSON.stringify({
          name: section.name,
          display_order: section.display_order,
          review_mode: section.review_mode,
          charter: section.charter,
        }),
      });
      setMessage(`已保存分区「${section.name}」`);
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "保存失败"));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-4">
      {error && <Notice tone="warn">{error}</Notice>}
      {message && <Notice tone="info">{message}</Notice>}

      <Panel title="新建分区" description="创建后可继续编辑；分区标识用于 URL，创建后不可修改">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="分区标识（slug）" htmlFor="new-section-slug">
            <Input
              id="new-section-slug"
              value={newSlug}
              onChange={(event) =>
                setNewSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
              placeholder="例如 anime"
            />
          </Field>
          <Field label="名称" htmlFor="new-section-name">
            <Input
              id="new-section-name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="例如 动画"
            />
          </Field>
          <Field label="审核模式" htmlFor="new-section-mode">
            <Select id="new-section-mode" value={newMode} onChange={(event) => setNewMode(event.target.value)}>
              <option value="pre">pre</option>
              <option value="review">review</option>
              <option value="staff">staff</option>
            </Select>
          </Field>
          <Field label="排序" htmlFor="new-section-order">
            <Input
              id="new-section-order"
              type="number"
              value={newOrder}
              onChange={(event) => setNewOrder(event.target.value)}
            />
          </Field>
          <Field label="公告" htmlFor="new-section-charter">
            <Textarea
              id="new-section-charter"
              value={newCharter}
              onChange={(event) => setNewCharter(event.target.value)}
            />
          </Field>
        </div>
        <div className="mt-3">
          <Button
            variant="primary"
            disabled={pending !== null || !newSlug.trim() || !newName.trim()}
            onClick={() => void createSection()}
          >
            {pending === "create-section" ? "创建中…" : "创建分区"}
          </Button>
        </div>
      </Panel>

      {items.map((section) => (
        <Panel key={section.slug} title={section.name} description={section.slug}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="名称" htmlFor={`section-name-${section.slug}`}>
              <Input
                id={`section-name-${section.slug}`}
                value={section.name}
                onChange={(event) => update(section.slug, { name: event.target.value })}
              />
            </Field>
            <Field label="排序" htmlFor={`section-order-${section.slug}`}>
              <Input
                id={`section-order-${section.slug}`}
                type="number"
                value={String(section.display_order)}
                onChange={(event) =>
                  update(section.slug, { display_order: Number(event.target.value) })
                }
              />
            </Field>
            <Field label="审核模式" htmlFor={`section-mode-${section.slug}`}>
              <Select
                id={`section-mode-${section.slug}`}
                value={section.review_mode}
                onChange={(event) => update(section.slug, { review_mode: event.target.value })}
              >
                <option value="auto">auto</option>
                <option value="review">review</option>
                <option value="staff">staff</option>
              </Select>
            </Field>
            <Field label="公告" htmlFor={`section-charter-${section.slug}`}>
              <Textarea
                id={`section-charter-${section.slug}`}
                value={section.charter}
                onChange={(event) => update(section.slug, { charter: event.target.value })}
              />
            </Field>
          </div>
          {section.categories.length > 0 && (
            <p className="mt-2 text-xs text-fg-2">
              分类：{section.categories.map((category) => category.name).join(" · ")}
            </p>
          )}
          <div className="mt-3 grid gap-2 border-t border-line pt-3">
            <p className="text-xs font-medium text-fg-2">添加分类</p>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label={`分类标识 ${section.slug}`}
                placeholder="分类标识（slug）"
                value={categoryInputs[section.slug]?.slug ?? ""}
                onChange={(event) =>
                  setCategoryInputs((previous) => ({
                    ...previous,
                    [section.slug]: {
                      ...(previous[section.slug] ?? { name: "" }),
                      slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    },
                  }))
                }
                className="h-9 w-44"
              />
              <Input
                aria-label={`分类名称 ${section.slug}`}
                placeholder="分类名称"
                value={categoryInputs[section.slug]?.name ?? ""}
                onChange={(event) =>
                  setCategoryInputs((previous) => ({
                    ...previous,
                    [section.slug]: {
                      ...(previous[section.slug] ?? { slug: "" }),
                      name: event.target.value,
                    },
                  }))
                }
                className="h-9 w-44"
              />
              <Button
                variant="default"
                disabled={pending !== null}
                onClick={() => void createCategory(section)}
              >
                添加分类
              </Button>
            </div>
          </div>
          <div className="mt-3">
            <Button
              variant="primary"
              disabled={pending !== null}
              onClick={() => void save(section)}
            >
              {pending === section.slug ? "保存中…" : "保存分区"}
            </Button>
          </div>
        </Panel>
      ))}
    </div>
  );
}
