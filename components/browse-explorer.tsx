"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { Section, SectionField, TorrentSummary } from "@kyokkou/contracts";
import Link from "next/link";
import { Rss } from "lucide-react";
import {
  BROWSE_PROMOS,
  BROWSE_SORTS,
  applySection,
  buildBrowseSearch,
  type BrowseFilters,
} from "@/lib/browse-filters";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Field, Input, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { TorrentRow } from "./torrent-row";

/**
 * 浏览列表与筛选控件。
 *
 * 状态全部写入 URL：改筛选就是改 URL，服务端按 URL 重新取数，
 * 所以刷新、分享、前进后退、分页都能复原同一份列表。
 * 组件本身不保存筛选副本，避免 URL 与界面不一致。
 */
export function BrowseExplorer({
  items,
  nextCursor,
  filters,
  sections,
  filterableFields,
  canDownload,
}: {
  items: TorrentSummary[];
  nextCursor: string | null;
  filters: BrowseFilters;
  sections: Section[];
  filterableFields: SectionField[];
  canDownload: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [queryDraft, setQueryDraft] = useState(filters.q);

  // URL 变化（含前进/后退）后，把搜索框同步回 URL 里的值。
  useEffect(() => {
    setQueryDraft(filters.q);
  }, [filters.q]);

  const activeSection = sections.find((section) => section.slug === filters.section);
  const categories = activeSection?.categories ?? sections.flatMap((section) => section.categories);

  // 用与浏览页完全相同的参数生成 RSS 订阅地址（不含 cursor：订阅总是取最新一页）。
  const rssParams = buildBrowseSearch(filters, { includeCursors: false });
  rssParams.delete("sort");
  const rssQuery = rssParams.toString();
  const rssHref = rssQuery.length > 0 ? `/me/rss?${rssQuery}` : "/me/rss";

  function navigate(next: BrowseFilters, cursor?: string) {
    const params = buildBrowseSearch(next, { cursor });
    const query = params.toString();
    const url = query.length > 0 ? `${pathname}?${query}` : pathname;
    startTransition(() => {
      router.push(url, { scroll: false });
    });
  }

  function apply(patch: Partial<BrowseFilters>) {
    navigate({ ...filters, ...patch, cursors: [] });
  }

  function applyFields(patch: Record<string, string>): void {
    // 一次只发一次导航：两个输入框（最小/最大）同时提交时不会互相覆盖。
    const fields = { ...filters.fields };
    for (const [paramKey, value] of Object.entries(patch)) {
      if (value.length === 0) delete fields[paramKey];
      else fields[paramKey] = value;
    }
    navigate({ ...filters, fields, cursors: [] });
  }

  function applyField(paramKey: string, value: string) {
    applyFields({ [paramKey]: value });
  }

  function clearAll() {
    navigate({
      section: "",
      category: "",
      promo: "",
      q: "",
      sort: "added_desc",
      fields: {},
      cursors: [],
    });
  }

  const chips = useMemo(() => {
    const output: { key: string; label: string; onRemove: () => void }[] = [];
    if (filters.section) {
      output.push({
        key: "section",
        label: activeSection?.name ?? filters.section,
        onRemove: () => navigate(applySection(filters, "", sections)),
      });
    }
    if (filters.category) {
      output.push({
        key: "category",
        label:
          categories.find((category) => category.slug === filters.category)?.name ?? filters.category,
        onRemove: () => apply({ category: "" }),
      });
    }
    if (filters.promo) {
      output.push({
        key: "promo",
        label: `促销 ${BROWSE_PROMOS.find(([value]) => value === filters.promo)?.[1] ?? filters.promo}`,
        onRemove: () => apply({ promo: "" }),
      });
    }
    if (filters.q) {
      output.push({ key: "q", label: `搜索：${filters.q}`, onRemove: () => apply({ q: "" }) });
    }
    for (const [paramKey, value] of Object.entries(filters.fields)) {
      const [base, bound] = paramKey.split(".");
      const fieldDef = filterableFields.find((field) => field.key === base);
      const suffix = bound === "min" ? " ≥ " : bound === "max" ? " ≤ " : "：";
      const display =
        fieldDef?.type === "boolean" ? (value === "1" ? "是" : "否") : value;
      output.push({
        key: `field.${paramKey}`,
        label: `${fieldDef?.label ?? base}${suffix}${display}`,
        onRemove: () => applyField(paramKey, ""),
      });
    }
    return output;
    // navigate/apply 每次渲染都是新函数，但行为只依赖 filters/sections，故不纳入依赖。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, sections, filterableFields, categories]);

  return (
    <div className="grid gap-4">
      <Panel
        title="筛选"
        description="分区、分类、促销、字段与排序都可组合；状态保存在网址里"
        right={
          <Link href={rssHref} className="inline-flex min-h-7 items-center gap-1 text-xs text-accent hover:underline">
            <Rss className="size-3" />
            订阅 RSS
          </Link>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="分区" htmlFor="browse-section">
            <Select
              id="browse-section"
              value={filters.section}
              disabled={pending}
              onChange={(event) => navigate(applySection(filters, event.target.value, sections))}
            >
              <option value="">全部分区</option>
              {sections.map((section) => (
                <option key={section.slug} value={section.slug}>
                  {section.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="分类" htmlFor="browse-category">
            <Select
              id="browse-category"
              value={filters.category}
              disabled={pending}
              onChange={(event) => apply({ category: event.target.value })}
            >
              <option value="">全部分类</option>
              {categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="促销" htmlFor="browse-promo">
            <Select
              id="browse-promo"
              value={filters.promo}
              disabled={pending}
              onChange={(event) => apply({ promo: event.target.value })}
            >
              {BROWSE_PROMOS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="排序" htmlFor="browse-sort">
            <Select
              id="browse-sort"
              value={filters.sort}
              disabled={pending}
              onChange={(event) => apply({ sort: event.target.value })}
            >
              {BROWSE_SORTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            apply({ q: queryDraft });
          }}
        >
          <Field label="搜索标题" htmlFor="browse-q" className="min-w-[220px] flex-1">
            <Input
              id="browse-q"
              value={queryDraft}
              placeholder="标题关键词，例如 Dune"
              disabled={pending}
              onChange={(event) => setQueryDraft(event.target.value)}
            />
          </Field>
          <Button type="submit" variant="primary" className="h-10 md:h-(--control-h-md)" disabled={pending}>
            搜索
          </Button>
        </form>

        {filterableFields.length > 0 && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {filterableFields.map((fieldDef) => (
              <FieldFilterInput
                key={fieldDef.key}
                fieldDef={fieldDef}
                filters={filters}
                disabled={pending}
                onApply={applyField}
                onApplyFields={applyFields}
              />
            ))}
          </div>
        )}

        {chips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1 rounded-pill border border-line bg-surface-2 px-2 py-0.5 text-2xs text-fg-1 hover:border-line-strong hover:text-fg-0"
              >
                {chip.label}
                <X className="size-3" />
              </button>
            ))}
            <button type="button" onClick={clearAll} className="text-2xs text-accent hover:underline">
              清除全部
            </button>
          </div>
        )}
      </Panel>

      {items.length === 0 ? (
        <EmptyState
          title="没有匹配的种子"
          description="尝试放宽筛选条件，或清除全部筛选重新浏览。"
          actions={
            <Button onClick={clearAll} variant="default">
              清除筛选
            </Button>
          }
        />
      ) : (
        <div className={pending ? "grid gap-2 opacity-60 transition-opacity" : "grid gap-2"} aria-busy={pending}>
          {items.map((torrent) => (
            <TorrentRow key={torrent.id} torrent={torrent} canDownload={canDownload} />
          ))}
        </div>
      )}

      {nextCursor && (
        <div className="flex justify-center">
          <Button variant="default" disabled={pending} onClick={() => navigate(filters, nextCursor)}>
            {pending ? "加载中…" : "加载更多"}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * 按字段类型渲染筛选控件：文本、数字（可区间）、布尔、选项。
 *
 * 文本与数字用本地草稿 + 失焦/回车提交，避免每敲一个字符就请求一次；
 * 下拉与布尔是离散选择，直接提交。
 */
function FieldFilterInput({
  fieldDef,
  filters,
  disabled,
  onApply,
  onApplyFields,
}: {
  fieldDef: SectionField;
  filters: BrowseFilters;
  disabled: boolean;
  onApply: (paramKey: string, value: string) => void;
  onApplyFields: (patch: Record<string, string>) => void;
}) {
  const value = filters.fields[fieldDef.key] ?? "";
  const maxParam = `${fieldDef.key}.max`;
  const maxValue = filters.fields[maxParam] ?? "";
  const [draft, setDraft] = useState(value);
  const [draftMax, setDraftMax] = useState(maxValue);

  useEffect(() => {
    setDraft(value);
    setDraftMax(maxValue);
  }, [value, maxValue]);

  if (fieldDef.type === "boolean") {
    return (
      <Field label={fieldDef.label} htmlFor={`browse-field-${fieldDef.key}`}>
        <Select
          id={`browse-field-${fieldDef.key}`}
          value={value}
          disabled={disabled}
          onChange={(event) => onApply(fieldDef.key, event.target.value)}
        >
          <option value="">全部</option>
          <option value="1">是</option>
          <option value="0">否</option>
        </Select>
      </Field>
    );
  }

  if (fieldDef.type === "select" || fieldDef.type === "multiselect") {
    return (
      <Field label={fieldDef.label} htmlFor={`browse-field-${fieldDef.key}`}>
        <Select
          id={`browse-field-${fieldDef.key}`}
          value={value}
          disabled={disabled}
          onChange={(event) => onApply(fieldDef.key, event.target.value)}
        >
          <option value="">全部</option>
          {(fieldDef.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  if (fieldDef.type === "number") {
    const minParam = `${fieldDef.key}.min`;
    const commit = () => {
      const patch: Record<string, string> = {};
      if (draft !== value) patch[minParam] = draft;
      if (draftMax !== maxValue) patch[maxParam] = draftMax;
      if (Object.keys(patch).length === 0) return;
      onApplyFields(patch);
    };
    return (
      <Field label={fieldDef.label} htmlFor={`browse-field-${fieldDef.key}`} hint="可只填一端">
        <div className="flex items-center gap-1.5">
          <Input
            id={`browse-field-${fieldDef.key}`}
            type="number"
            inputMode="decimal"
            placeholder="最小"
            value={draft}
            disabled={disabled}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
            }}
          />
          <span className="text-xs text-fg-2">–</span>
          <Input
            type="number"
            inputMode="decimal"
            aria-label={`${fieldDef.label}最大值`}
            placeholder="最大"
            value={draftMax}
            disabled={disabled}
            onChange={(event) => setDraftMax(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
            }}
          />
        </div>
      </Field>
    );
  }

  return (
    <Field label={fieldDef.label} htmlFor={`browse-field-${fieldDef.key}`} hint="包含即匹配">
      <Input
        id={`browse-field-${fieldDef.key}`}
        value={draft}
        placeholder="包含文字"
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== value) onApply(fieldDef.key, draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (draft !== value) onApply(fieldDef.key, draft);
          }
        }}
      />
    </Field>
  );
}
