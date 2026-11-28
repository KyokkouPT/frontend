"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  Promo,
  SectionField,
  StaffTorrentDetail,
  UpdateStaffTorrentResponse,
} from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { formatBytes, formatNumber, formatRelativeTime } from "@/lib/format";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

const PROMO_LABEL: Record<Promo, string> = {
  none: "无",
  free: "免费",
  "2x": "双倍",
  "50": "五折",
  "30": "三折",
};

const TAGS_MAX = 8;

/**
 * 站务种子编辑表单。
 *
 * 两类改动权限不同：
 * - 内容类（标题/描述/促销/零魔/标签/字段值）→ staff.review
 * - 结构类（分区/分类）→ 额外需要 staff.settings
 *
 * 没有 settings 权限时，分区选择被禁用并说明原因，而不是保存时才报错。
 */
export function StaffTorrentForm({
  torrent,
  canEditStructure,
  canPin,
  canDelete,
  canAnonymize,
  sections,
  sectionFields,
}: {
  torrent: StaffTorrentDetail;
  canEditStructure: boolean;
  canPin: boolean;
  canDelete: boolean;
  canAnonymize: boolean;
  /** 全部可用的 `分区 -> 分类` 与字段定义，用于切换分区时联动。 */
  sections: { slug: string; name: string; categories: { slug: string; name: string }[]; fields: SectionField[] }[];
  sectionFields: SectionField[];
}) {
  const router = useRouter();

  const [name, setName] = useState(torrent.name);
  const [description, setDescription] = useState(torrent.description ?? "");
  const [promo, setPromo] = useState<Promo>(torrent.promo);
  const [promoEndsAt, setPromoEndsAt] = useState(toLocalInput(torrent.promo_ends_at));
  const [pinLevel, setPinLevel] = useState(torrent.pin_level);
  const [pinNote, setPinNote] = useState(torrent.pin_note ?? "");
  const [anonymous, setAnonymous] = useState(torrent.anonymous);
  const [zeroBonus, setZeroBonus] = useState(torrent.zero_bonus);
  const [tags, setTags] = useState(torrent.tags.join(", "));
  const [section, setSection] = useState(torrent.section.slug);
  const [category, setCategory] = useState(torrent.category.slug);
  const [meta, setMeta] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(torrent.meta).map(([key, value]) => [key, String(value)])),
  );

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // 分区切换后字段定义与分类列表都会变，统一从 sections 里取。
  const activeSection = sections.find((item) => item.slug === section);
  const categories = activeSection?.categories ?? [];
  const fields = useMemo<SectionField[]>(
    () => (section === torrent.section.slug ? sectionFields : (activeSection?.fields ?? [])),
    [section, torrent.section.slug, sectionFields, activeSection],
  );

  const promoChanged = promo !== torrent.promo;
  const tagsChanged = parseTags(tags).join(",") !== torrent.tags.join(",");
  const structureChanged = section !== torrent.section.slug || category !== torrent.category.slug;
  const dirty =
    name !== torrent.name ||
    description !== (torrent.description ?? "") ||
    promoChanged ||
    fromLocalInput(promoEndsAt) !== torrent.promo_ends_at ||
    pinLevel !== torrent.pin_level ||
    pinNote !== (torrent.pin_note ?? "") ||
    anonymous !== torrent.anonymous ||
    zeroBonus !== torrent.zero_bonus ||
    tagsChanged ||
    structureChanged ||
    metaChanged(meta, torrent.meta);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    setFieldErrors({});

    if (structureChanged && category === "") {
      setError("请先选择目标分区的分类。");
      setPending(false);
      return;
    }

    const payload: Record<string, unknown> = {};
    if (name !== torrent.name) payload.name = name.trim();
    if (description !== (torrent.description ?? "")) payload.description = description.trim() || null;
    if (promoChanged) payload.promo = promo;
    const nextEndsAt = fromLocalInput(promoEndsAt);
    if (nextEndsAt !== torrent.promo_ends_at) payload.promo_ends_at = nextEndsAt;
    if (pinLevel !== torrent.pin_level) payload.pin_level = pinLevel;
    if (pinNote !== (torrent.pin_note ?? "")) payload.pin_note = pinNote.trim() || null;
    if (anonymous !== torrent.anonymous) payload.anonymous = anonymous;
    if (zeroBonus !== torrent.zero_bonus) payload.zero_bonus = zeroBonus;
    if (tagsChanged) payload.tags = parseTags(tags);
    if (structureChanged) {
      if (section !== torrent.section.slug) payload.section = section;
      if (category !== torrent.category.slug) payload.category = category;
    }
    if (metaChanged(meta, torrent.meta)) payload.meta = coerceMeta(meta, fields);

    try {
      const result = await apiFetch<UpdateStaffTorrentResponse>(
        `/api/v1/staff/torrents/${String(torrent.id)}`,
        { method: "PATCH", body: JSON.stringify(payload) },
      );

      if (result.changed.length === 0) {
        setNotice("没有可保存的变更。");
      } else {
        setNotice(
          result.affects_traffic
            ? "已保存。促销改动会对后续 announce 的流量计算立即生效。"
            : "已保存。",
        );
      }
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(caught.fields?.[0]?.message ?? caught.message);
        if (caught.fields) {
          setFieldErrors(
            Object.fromEntries(caught.fields.map((item) => [item.path, item.message])),
          );
        }
      } else {
        setError("保存失败，请稍后重试");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Panel title="基本信息" description="标题、状态与统计数据；统计数据来自 Tracker，不可手改">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-2xs tracking-[0.06em] text-fg-2 uppercase">infohash</dt>
            <dd className="mt-0.5 font-mono text-2xs break-all text-fg-1">{torrent.info_hash}</dd>
          </div>
          <div>
            <dt className="text-2xs tracking-[0.06em] text-fg-2 uppercase">发布者</dt>
            <dd className="mt-0.5 text-fg-1">{torrent.uploader?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-2xs tracking-[0.06em] text-fg-2 uppercase">做种 / 下载 / 完成</dt>
            <dd className="mt-0.5 font-mono text-xs text-fg-1">
              {formatNumber(torrent.seeders)} / {formatNumber(torrent.leechers)} /{" "}
              {formatNumber(torrent.completed)}
            </dd>
          </div>
          <div>
            <dt className="text-2xs tracking-[0.06em] text-fg-2 uppercase">体积 / 发布</dt>
            <dd className="mt-0.5 text-fg-1">
              {formatBytes(torrent.size)}
              <span className="text-fg-2"> · {formatRelativeTime(torrent.created_at)}</span>
            </dd>
          </div>
        </dl>
      </Panel>

      <form onSubmit={submit} className="grid gap-4">
        {error && <Notice tone="warn">{error}</Notice>}
        {notice && <Notice tone="info">{notice}</Notice>}

        <Panel title="内容" description="改动会立即对站内展示生效">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="标题"
              htmlFor="staff-torrent-name"
              required
              className="sm:col-span-2"
              hint="1–255 个字符；会出现在浏览页与详情页"
            >
              <Input
                id="staff-torrent-name"
                value={name}
                maxLength={255}
                required
                onChange={(event) => setName(event.target.value)}
              />
            </Field>

            <Field
              label="促销"
              htmlFor="staff-torrent-promo"
              hint="保存后立即影响后续 announce 的流量计算"
            >
              <Select
                id="staff-torrent-promo"
                value={promo}
                onChange={(event) => setPromo(event.target.value as Promo)}
              >
                {(Object.keys(PROMO_LABEL) as Promo[]).map((value) => (
                  <option key={value} value={value}>
                    {PROMO_LABEL[value]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="促销到期时间"
              htmlFor="staff-torrent-promo-ends"
              hint="到期后按站务的「促销设置 → 到期转换」处理；留空表示不过期"
            >
              <Input
                id="staff-torrent-promo-ends"
                type="datetime-local"
                value={promoEndsAt}
                onChange={(event) => setPromoEndsAt(event.target.value)}
              />
            </Field>

            <Field label="零魔种子" htmlFor="staff-torrent-zero-bonus" hint="做种魔力权重 0.2">
              <label className="flex h-10 items-center gap-2 text-sm md:h-[34px]">
                <input
                  id="staff-torrent-zero-bonus"
                  type="checkbox"
                  checked={zeroBonus}
                  onChange={(event) => setZeroBonus(event.target.checked)}
                />
                标记为零魔种子
              </label>
            </Field>

            <Field
              label="标签"
              htmlFor="staff-torrent-tags"
              className="sm:col-span-2"
              hint={`逗号分隔，最多 ${String(TAGS_MAX)} 个，自动去重`}
            >
              <Input
                id="staff-torrent-tags"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder="中字,HDR"
              />
            </Field>

            <Field
              label="描述"
              htmlFor="staff-torrent-description"
              className="sm:col-span-2"
              hint="支持 Markdown；留空则清除"
            >
              <Textarea
                id="staff-torrent-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel
          title="分区与分类"
          description={
            canEditStructure
              ? "换分区会改变浏览页归类、字段定义与分区策略"
              : "修改分区或分类需要站点设置权限"
          }
        >
          {!canEditStructure && (
            <Notice tone="info" className="mb-3">
              当前账号没有「站点设置」权限，分区与分类为只读。
            </Notice>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="分区"
              htmlFor="staff-torrent-section"
              hint={structureChanged ? "切换分区后需要重新选择分类与字段" : undefined}
            >
              <Select
                id="staff-torrent-section"
                value={section}
                disabled={!canEditStructure}
                onChange={(event) => {
                  const next = event.target.value;
                  setSection(next);
                  // 分类必须落在新分区里；自动选第一个，避免提交无效组合。
                  const nextSection = sections.find((item) => item.slug === next);
                  setCategory(nextSection?.categories[0]?.slug ?? "");
                  // 字段值属于原分区，换分区后整体重置。
                  setMeta({});
                }}
              >
                {sections.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="分类"
              htmlFor="staff-torrent-category"
              required={structureChanged}
              hint={categories.length === 0 ? "该分区没有分类" : undefined}
            >
              <Select
                id="staff-torrent-category"
                value={category}
                disabled={!canEditStructure || categories.length === 0}
                onChange={(event) => setCategory(event.target.value)}
              >
                {category === "" && <option value="">请选择分类</option>}
                {categories.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Panel>

        <Panel title="置顶与匿名" description="置顶影响浏览列表排序；匿名发布对外不显示上传者">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="置顶级别"
              htmlFor="staff-torrent-pin"
              hint={canPin ? "一级排在二级之后；取消置顶选「不置顶」" : "当前账号没有置顶权限"}
            >
              <Select
                id="staff-torrent-pin"
                value={String(pinLevel)}
                disabled={!canPin}
                onChange={(event) => setPinLevel(Number(event.target.value))}
              >
                <option value="0">不置顶</option>
                <option value="1">一级置顶</option>
                <option value="2">二级置顶</option>
              </Select>
            </Field>

            <Field label="置顶说明" htmlFor="staff-torrent-pin-note" hint="展示为悬浮提示，留空则显示「站务置顶」">
              <Input
                id="staff-torrent-pin-note"
                value={pinNote}
                maxLength={120}
                disabled={!canPin}
                onChange={(event) => setPinNote(event.target.value)}
                placeholder="例如 编辑推荐"
              />
            </Field>

            <Field
              label="匿名发布"
              htmlFor="staff-torrent-anonymous"
              className="sm:col-span-2"
              hint={
                canAnonymize
                  ? "开启后公开列表与详情不显示发布者；站务后台仍可见真实发布者"
                  : "当前账号没有匿名发布权限"
              }
            >
              <label className="flex h-10 items-center gap-2 text-sm md:h-[34px]">
                <input
                  id="staff-torrent-anonymous"
                  type="checkbox"
                  checked={anonymous}
                  disabled={!canAnonymize}
                  onChange={(event) => setAnonymous(event.target.checked)}
                />
                对外隐藏发布者
              </label>
            </Field>
          </div>
        </Panel>

        {fields.length > 0 && (
          <Panel title="分区字段" description="按字段定义校验；清除某个值会同时删除该字段的筛选用数据">
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <Field
                  key={field.key}
                  label={field.label}
                  htmlFor={`staff-field-${field.key}`}
                  required={field.required}
                  hint={field.hint}
                >
                  <FieldControl
                    field={field}
                    value={meta[field.key] ?? ""}
                    error={fieldErrors[`meta.${field.key}`]}
                    onChange={(value) =>
                      setMeta((previous) => ({ ...previous, [field.key]: value }))
                    }
                  />
                </Field>
              ))}
            </div>
          </Panel>
        )}

        <DeletePanel torrent={torrent} canDelete={canDelete} />

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" size="lg" disabled={pending || !dirty}>
            {pending ? "保存中…" : dirty ? "保存修改" : "没有变更"}
          </Button>
          <Link
            href="/staff/torrents"
            className="inline-flex h-10 items-center rounded-sm border border-line bg-surface-1 px-4 text-sm text-fg-1 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-0"
          >
            返回列表
          </Link>
          <Link
            href={`/t/${String(torrent.id)}`}
            className="text-xs text-accent hover:underline"
          >
            查看前台页面 ↗
          </Link>
        </div>
      </form>
    </div>
  );
}

/** 按字段类型渲染输入控件。 */
function FieldControl({
  field,
  value,
  error,
  onChange,
}: {
  field: SectionField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  if (field.type === "boolean") {
    return (
      <Select
        id={`staff-field-${field.key}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">未设置</option>
        <option value="1">是</option>
        <option value="0">否</option>
      </Select>
    );
  }

  if ((field.type === "select" || field.type === "multiselect") && field.options) {
    return (
      <Select
        id={`staff-field-${field.key}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">未设置</option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </Select>
    );
  }

  return (
    <Input
      id={`staff-field-${field.key}`}
      type={field.type === "number" ? "number" : "text"}
      inputMode={field.type === "number" ? "decimal" : undefined}
      value={value}
      aria-invalid={error ? true : undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** 时间戳 → datetime-local 需要的本地时间字符串。 */
function toLocalInput(timestamp: number | null): string {
  if (timestamp === null) return "";
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** datetime-local 字符串 → 时间戳；空字符串表示「不过期」。 */
function fromLocalInput(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function parseTags(raw: string): string[] {
  return [...new Set(raw.split(",").map((tag) => tag.trim()).filter((tag) => tag.length > 0))].slice(
    0,
    TAGS_MAX,
  );
}

function metaChanged(next: Record<string, string>, original: Record<string, string | number | boolean>) {
  const keys = new Set([...Object.keys(next), ...Object.keys(original)]);
  for (const key of keys) {
    const a = next[key] ?? "";
    const b = original[key] === undefined ? "" : String(original[key]);
    if (a !== b) return true;
  }
  return false;
}

/** 空字符串表示「清除该字段」；数字字段转成 number，布尔转成 0/1。 */
function coerceMeta(
  meta: Record<string, string>,
  fields: SectionField[],
): Record<string, string | number | boolean> {
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const output: Record<string, string | number | boolean> = {};
  for (const [key, raw] of Object.entries(meta)) {
    const field = byKey.get(key);
    if (!field || raw === "") continue;
    if (field.type === "number") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) output[key] = parsed;
    } else if (field.type === "boolean") {
      output[key] = raw === "1" || raw === "true";
    } else {
      output[key] = raw;
    }
  }
  return output;
}

/**
 * 删除 / 恢复面板。
 *
 * 删除是软删除：种子从公开列表、详情、RSS、首页全部消失，但数据仍在，
 * 可以恢复；发布者会收到带原因的站内通知。
 */
function DeletePanel({ torrent, canDelete }: { torrent: StaffTorrentDetail; canDelete: boolean }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const deleted = torrent.deleted_at !== null;

  async function act() {
    setPending(true);
    setError(null);
    try {
      if (deleted) {
        await apiFetch(`/api/v1/staff/torrents/${String(torrent.id)}/restore`, {
          method: "POST",
          body: JSON.stringify({}),
        });
      } else {
        await apiFetch(`/api/v1/staff/torrents/${String(torrent.id)}`, {
          method: "DELETE",
          body: JSON.stringify({ reason: reason.trim() }),
        });
      }
      setConfirming(false);
      setReason("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? (caught.fields?.[0]?.message ?? caught.message) : "操作失败");
    } finally {
      setPending(false);
    }
  }

  if (!canDelete) return null;

  return (
    <Panel
      title="删除与恢复"
      description={
        deleted
          ? "该种子已删除：公开列表、详情、RSS、首页都不再出现，数据仍保留可恢复"
          : "删除是软删除：对外立即隐藏，可恢复；发布者会收到带原因的站内通知"
      }
      right={deleted ? <Badge tone="danger">已删除</Badge> : undefined}
    >
      {error && <Notice tone="warn" className="mb-3">{error}</Notice>}

      {deleted ? (
        <div className="grid gap-3">
          {torrent.delete_reason && (
            <p className="text-sm text-fg-1">
              删除原因：<span className="text-fg-0">{torrent.delete_reason}</span>
            </p>
          )}
          <div>
            <Button variant="default" disabled={pending} onClick={() => void act()}>
              {pending ? "恢复中…" : "恢复该种子"}
            </Button>
          </div>
        </div>
      ) : confirming ? (
        <div className="grid gap-3">
          <Field label="删除原因" htmlFor="staff-torrent-delete-reason" required hint="会通过站内通知发给发布者，至少 2 个字">
            <Textarea
              id="staff-torrent-delete-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="例如 资源失效，请检查后重新发布"
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={pending || reason.trim().length < 2}
              onClick={() => void act()}
            >
              {pending ? "删除中…" : "确认删除"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                setError(null);
              }}
              className="text-xs text-fg-2 hover:text-fg-0"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <Button variant="default" onClick={() => setConfirming(true)}>
          删除该种子…
        </Button>
      )}
    </Panel>
  );
}
