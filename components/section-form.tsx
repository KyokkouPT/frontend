"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SectionField, SectionFieldType, StaffSectionItem } from "@kyokkou/contracts";
import { ApiClientError, apiFetch, apiPost } from "@/lib/api/client";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/field";
import { Badge } from "./ui/badge";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? (error.fields?.[0]?.message ?? error.message) : fallback;
}

/** 新建与编辑共用同一个表单布局。 */
export function SectionForm({
  mode,
  section,
}: {
  mode: "create" | "edit";
  section?: StaffSectionItem;
}) {
  const router = useRouter();
  const [slug, setSlug] = useState(section?.slug ?? "");
  const [name, setName] = useState(section?.name ?? "");
  const [reviewMode, setReviewMode] = useState(section?.review_mode ?? "pre");
  const [order, setOrder] = useState(String(section?.display_order ?? 0));
  const [charter, setCharter] = useState(section?.charter ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (mode === "create") {
        await apiPost("/api/v1/staff/sections", {
          slug: slug.trim(),
          name: name.trim(),
          review_mode: reviewMode,
          display_order: Number(order) || 0,
          charter: charter.trim() || undefined,
        });
      } else if (section) {
        await apiFetch(`/api/v1/staff/sections/${encodeURIComponent(section.slug)}`, {
          method: "PUT",
          body: JSON.stringify({
            name: name.trim(),
            review_mode: reviewMode,
            display_order: Number(order) || 0,
            charter,
          }),
        });
      }
      router.push("/staff/sections");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, mode === "create" ? "创建分区失败" : "保存失败"));
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-lg border border-line bg-surface-1 p-5">
      {error && <Notice tone="warn">{error}</Notice>}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="分区标识（slug）" htmlFor="section-slug" required hint="小写字母/数字/连字符；创建后不可修改">
          <Input
            id="section-slug"
            value={slug}
            onChange={(event) =>
              setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
            }
            required={mode === "create"}
            disabled={mode === "edit"}
            placeholder="例如 anime"
          />
        </Field>

        <Field label="名称" htmlFor="section-name" required>
          <Input
            id="section-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            placeholder="例如 动画"
          />
        </Field>

        <Field label="审核模式" htmlFor="section-review-mode">
          <Select
            id="section-review-mode"
            value={reviewMode}
            onChange={(event) => setReviewMode(event.target.value)}
          >
            <option value="pre">pre（发布前审核）</option>
            <option value="review">review</option>
            <option value="staff">staff</option>
          </Select>
        </Field>

        <Field label="排序" htmlFor="section-order">
          <Input
            id="section-order"
            type="number"
            value={order}
            onChange={(event) => setOrder(event.target.value)}
          />
        </Field>

        <Field label="公告" htmlFor="section-charter">
          <Textarea
            id="section-charter"
            value={charter}
            onChange={(event) => setCharter(event.target.value)}
            placeholder="命名规范、允许的内容等"
          />
        </Field>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="primary" type="submit" disabled={pending}>
          {pending ? "保存中…" : mode === "create" ? "创建分区" : "保存修改"}
        </Button>
        <Link
          href="/staff/sections"
          className="inline-flex h-10 items-center rounded-sm border border-line bg-surface-1 px-4 text-sm text-fg-1 transition-colors hover:border-line-strong hover:text-fg-0"
        >
          取消
        </Link>
      </div>
    </form>
  );
}

/** 编辑页的分类管理：列出已有分类并可新增。 */
export function CategoryManager({ section }: { section: StaffSectionItem }) {
  const router = useRouter();
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      await apiPost("/api/v1/staff/categories", {
        section_slug: section.slug,
        slug: slug.trim(),
        name: name.trim(),
      });
      setMessage(`已添加分类「${name.trim()}」`);
      setSlug("");
      setName("");
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "添加分类失败"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="分类" description={`分区「${section.name}」下的分类，供发布种子时选择`}>
      {error && <Notice tone="warn">{error}</Notice>}
      {message && <Notice tone="info">{message}</Notice>}

      {section.categories.length === 0 ? (
        <p className="text-sm text-fg-2">还没有分类。</p>
      ) : (
        <ul className="mb-4 grid gap-1.5">
          {section.categories.map((category) => (
            <li key={category.slug} className="flex items-center gap-2 text-sm">
              <b className="font-medium">{category.name}</b>
              <span className="font-mono text-2xs text-fg-2">{category.slug}</span>
              <span className="ml-auto text-2xs text-fg-2">排序 {category.display_order}</span>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="grid gap-3 border-t border-line pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="分类标识（slug）" htmlFor="category-slug" required>
            <Input
              id="category-slug"
              value={slug}
              onChange={(event) =>
                setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
              required
              placeholder="例如 anime-sub"
            />
          </Field>
          <Field label="分类名称" htmlFor="category-name" required>
            <Input
              id="category-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              placeholder="例如 字幕"
            />
          </Field>
        </div>
        <div>
          <Button variant="primary" type="submit" disabled={pending}>
            {pending ? "添加中…" : "添加分类"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

const FIELD_TYPE_LABEL: Record<SectionFieldType, string> = {
  text: "文本",
  number: "数字",
  boolean: "布尔",
  select: "单选",
  multiselect: "多选",
};

const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;

type DraftField = {
  key: string;
  label: string;
  type: SectionFieldType;
  optionsText: string;
  required: boolean;
  filterable: boolean;
  hint: string;
};

function toDraft(field: SectionField): DraftField {
  return {
    key: field.key,
    label: field.label,
    type: field.type,
    optionsText: (field.options ?? []).join("\n"),
    required: field.required,
    filterable: field.filterable,
    hint: field.hint ?? "",
  };
}

function newDraft(): DraftField {
  return {
    key: "",
    label: "",
    type: "text",
    optionsText: "",
    required: false,
    filterable: true,
    hint: "",
  };
}

function optionsOf(draft: DraftField): string[] {
  return [...new Set(draft.optionsText.split("\n").map((item) => item.trim()).filter((item) => item.length > 0))];
}

/** 前端即时校验，避免提交后才报错。返回 null 表示通过。 */
function validateDrafts(drafts: DraftField[]): string | null {
  const seen = new Set<string>();
  for (const [index, draft] of drafts.entries()) {
    const label = draft.label.trim() || `第 ${String(index + 1)} 个字段`;
    if (!FIELD_KEY_PATTERN.test(draft.key)) {
      return `「${label}」的标识不合法：只能用小写字母开头，后接小写字母/数字/下划线，最长 32 位`;
    }
    if (seen.has(draft.key)) return `字段标识重复：${draft.key}`;
    seen.add(draft.key);
    if (draft.label.trim().length === 0) return `「${draft.key}」缺少显示名`;
    if ((draft.type === "select" || draft.type === "multiselect") && optionsOf(draft).length === 0) {
      return `「${label}」是选项型字段，至少需要一个选项`;
    }
  }
  return null;
}

/**
 * 分区字段编辑器。
 *
 * 字段定义决定上传表单、详情展示和浏览页筛选（`field.<key>`）。
 * 删除字段不会清除已有种子的字段值 —— 那些数据保留下来作为历史，
 * 只是不再参与筛选。后端会把受影响的 key 以 `orphaned_fields` 返回。
 */
export function SectionFieldEditor({ section }: { section: StaffSectionItem }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<DraftField[]>(() => section.fields.map(toDraft));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const original = section.fields.map(toDraft);
  const dirty = JSON.stringify(drafts) !== JSON.stringify(original);

  function update(index: number, patch: Partial<DraftField>) {
    setDrafts((previous) =>
      previous.map((draft, position) => (position === index ? { ...draft, ...patch } : draft)),
    );
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const invalid = validateDrafts(drafts);
    if (invalid !== null) {
      setError(invalid);
      return;
    }

    setPending(true);
    try {
      const fields = drafts.map((draft, index) => ({
        key: draft.key,
        label: draft.label.trim(),
        type: draft.type,
        ...(draft.type === "select" || draft.type === "multiselect"
          ? { options: optionsOf(draft) }
          : {}),
        required: draft.required,
        filterable: draft.filterable,
        display_order: index,
        ...(draft.hint.trim() ? { hint: draft.hint.trim() } : {}),
      }));

      const result = await apiFetch<{ ok: boolean; orphaned_fields: string[] }>(
        `/api/v1/staff/sections/${encodeURIComponent(section.slug)}`,
        { method: "PUT", body: JSON.stringify({ fields }) },
      );

      setMessage(
        result.orphaned_fields.length > 0
          ? `已保存。以下字段已删除，但历史数据保留：${result.orphaned_fields.join("、")}`
          : "已保存字段定义。",
      );
      router.refresh();
    } catch (caught) {
      setError(errorText(caught, "保存字段失败"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel
      title="分区字段"
      description="决定上传表单、详情展示与浏览页筛选（field.<key>）；改动对所有种子立即生效"
      right={
        <Badge tone={drafts.length > 0 ? "accent" : "muted"}>{`${String(drafts.length)} 个字段`}</Badge>
      }
    >
      {error && <Notice tone="warn" className="mb-3">{error}</Notice>}
      {message && <Notice tone="info" className="mb-3">{message}</Notice>}

      <form onSubmit={save} className="grid gap-3">
        {drafts.length === 0 && (
          <p className="text-sm text-fg-2">
            还没有字段。没有字段的分区在浏览页只能按分区/分类/促销筛选。
          </p>
        )}

        {drafts.map((draft, index) => {
          const options = optionsOf(draft);
          return (
            <div
              key={`field-${String(index)}`}
              className="grid gap-3 rounded-md border border-line bg-surface-1 p-3 sm:grid-cols-2"
            >
              <Field
                label="标识（key）"
                htmlFor={`field-key-${String(index)}`}
                required
                hint="用于 URL 参数 field.<key>；已有种子用过就不建议改"
              >
                <Input
                  id={`field-key-${String(index)}`}
                  value={draft.key}
                  onChange={(event) =>
                    update(index, {
                      key: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                    })
                  }
                  placeholder="例如 resolution"
                  required
                />
              </Field>

              <Field label="显示名" htmlFor={`field-label-${String(index)}`} required>
                <Input
                  id={`field-label-${String(index)}`}
                  value={draft.label}
                  onChange={(event) => update(index, { label: event.target.value })}
                  placeholder="例如 分辨率"
                  required
                />
              </Field>

              <Field label="类型" htmlFor={`field-type-${String(index)}`}>
                <Select
                  id={`field-type-${String(index)}`}
                  value={draft.type}
                  onChange={(event) =>
                    update(index, { type: event.target.value as SectionFieldType })
                  }
                >
                  {(Object.keys(FIELD_TYPE_LABEL) as SectionFieldType[]).map((type) => (
                    <option key={type} value={type}>
                      {FIELD_TYPE_LABEL[type]}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field
                label="提示"
                htmlFor={`field-hint-${String(index)}`}
                hint="显示在上传表单控件下方"
              >
                <Input
                  id={`field-hint-${String(index)}`}
                  value={draft.hint}
                  onChange={(event) => update(index, { hint: event.target.value })}
                  placeholder="可留空"
                />
              </Field>

              {(draft.type === "select" || draft.type === "multiselect") && (
                <Field
                  label="选项"
                  htmlFor={`field-options-${String(index)}`}
                  required
                  className="sm:col-span-2"
                  hint={`每行一个，共 ${String(options.length)} 个；重复项会自动去重`}
                >
                  <Textarea
                    id={`field-options-${String(index)}`}
                    value={draft.optionsText}
                    onChange={(event) => update(index, { optionsText: event.target.value })}
                    placeholder={"2160p\n1080p\n720p"}
                  />
                </Field>
              )}

              <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                <label className="flex items-center gap-2 text-xs text-fg-1">
                  <input
                    type="checkbox"
                    checked={draft.required}
                    onChange={(event) => update(index, { required: event.target.checked })}
                  />
                  发布时必填
                </label>
                <label className="flex items-center gap-2 text-xs text-fg-1">
                  <input
                    type="checkbox"
                    checked={draft.filterable}
                    onChange={(event) => update(index, { filterable: event.target.checked })}
                  />
                  允许在浏览页筛选
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDrafts((previous) => previous.filter((_, position) => position !== index))
                  }
                  className="ml-auto text-2xs text-danger hover:underline"
                >
                  删除字段
                </button>
              </div>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="default"
            onClick={() => setDrafts((previous) => [...previous, newDraft()])}
            disabled={pending || drafts.length >= 40}
          >
            + 添加字段
          </Button>
          <Button type="submit" variant="primary" disabled={pending || !dirty}>
            {pending ? "保存中…" : dirty ? "保存字段" : "没有变更"}
          </Button>
          {dirty && (
            <button
              type="button"
              onClick={() => setDrafts(section.fields.map(toDraft))}
              className="text-2xs text-fg-2 hover:text-fg-0"
            >
              撤销修改
            </button>
          )}
        </div>

        <p className="text-2xs leading-relaxed text-fg-2">
          删除字段不会清除已有种子的字段值 —— 数据保留作历史，只是不再参与筛选。
          改动字段类型会让已有值按新类型重新校验，可能造成筛选结果不符预期。
        </p>
      </form>
    </Panel>
  );
}
