import type { Section, SectionField } from "@kyokkou/contracts";

/**
 * 浏览页筛选状态：URL 是唯一真相。
 *
 * 这样刷新、分享链接、浏览器前进/后退、以及「加载更多」翻过的页都能原样恢复。
 * 这里只放纯函数，服务端页面与客户端控件共用同一份解析/序列化逻辑。
 */

export type BrowseFilters = {
  section: string;
  category: string;
  promo: string;
  q: string;
  sort: string;
  /** key 是去掉 `field.` 前缀后的参数名，例如 `year` 或 `year.min`。 */
  fields: Record<string, string>;
  /** 已加载的后续页游标链；第一个元素对应第 2 页。 */
  cursors: string[];
};

export const BROWSE_SORTS = [
  ["added_desc", "最新发布"],
  ["seeders_desc", "做种最多"],
  ["size_desc", "体积最大"],
  ["completed_desc", "完成最多"],
] as const;

export const BROWSE_PROMOS = [
  ["", "全部促销"],
  ["free", "免费"],
  ["2x", "双倍"],
  ["50", "五折"],
  ["30", "三折"],
] as const;

const SORT_VALUES = new Set<string>(BROWSE_SORTS.map(([value]) => value));
const PROMO_VALUES = new Set(["free", "2x", "50", "30"]);
const FIELD_PARAM = /^field\.([a-z][a-z0-9_]{0,31}(?:\.(?:min|max))?)$/;

export const EMPTY_FILTERS: BrowseFilters = {
  section: "",
  category: "",
  promo: "",
  q: "",
  sort: "added_desc",
  fields: {},
  cursors: [],
};

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function all(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

export function parseBrowseFilters(
  params: Record<string, string | string[] | undefined>,
): BrowseFilters {
  const sortText = first(params.sort);

  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    const match = FIELD_PARAM.exec(key);
    if (!match) continue;
    const raw = first(value);
    if (raw.length === 0) continue;
    fields[match[1]!] = raw;
  }

  const promo = first(params.promo);

  return {
    section: first(params.section),
    category: first(params.category),
    promo: PROMO_VALUES.has(promo) ? promo : "",
    q: first(params.q),
    sort: SORT_VALUES.has(sortText) ? sortText : "added_desc",
    fields,
    cursors: all(params.cursor).filter((value) => value.length > 0),
  };
}

/** 序列化成 URL 查询串；空值不写入，保证链接可读、可分享。 */
export function buildBrowseSearch(
  filters: BrowseFilters,
  options: { cursor?: string; includeCursors?: boolean } = {},
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.section) params.set("section", filters.section);
  if (filters.category) params.set("category", filters.category);
  if (filters.promo) params.set("promo", filters.promo);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.sort && filters.sort !== "added_desc") params.set("sort", filters.sort);
  for (const [key, value] of Object.entries(filters.fields)) {
    if (value.length > 0) params.set(`field.${key}`, value);
  }
  if (options.includeCursors !== false) {
    for (const cursor of filters.cursors) params.append("cursor", cursor);
  }
  if (options.cursor) params.append("cursor", options.cursor);
  return params;
}

/** 只发给后端 API 的查询串：固定每页条数，游标单独传。 */
export function buildApiSearch(
  filters: BrowseFilters,
  options: { limit: number; cursor?: string },
): URLSearchParams {
  const params = buildBrowseSearch(filters, { includeCursors: false });
  params.set("limit", String(options.limit));
  if (options.cursor) params.set("cursor", options.cursor);
  return params;
}

/**
 * 当前分区可用的筛选字段。
 *
 * 未选分区时取全部分区的并集（同 key 取第一个），与后端 `loadFieldDefinitions` 一致；
 * 只保留 filterable 的字段。
 */
export function filterableFieldsFor(
  sections: Section[],
  sectionSlug: string,
): SectionField[] {
  const source = sectionSlug
    ? sections.filter((section) => section.slug === sectionSlug)
    : sections;

  const output: SectionField[] = [];
  const seen = new Set<string>();
  for (const section of source) {
    for (const field of section.fields) {
      if (!field.filterable || seen.has(field.key)) continue;
      seen.add(field.key);
      output.push(field);
    }
  }
  return output;
}

/**
 * 切换分区：清掉不属于新分区的分类与字段，并重置分页。
 * 保留关键词、促销与排序，因为这些与分区无关。
 */
export function applySection(
  filters: BrowseFilters,
  sectionSlug: string,
  sections: Section[],
): BrowseFilters {
  const allowed = new Set(filterableFieldsFor(sections, sectionSlug).map((field) => field.key));
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters.fields)) {
    const base = key.replace(/\.(min|max)$/, "");
    if (allowed.has(base)) fields[key] = value;
  }

  const next = sections.find((section) => section.slug === sectionSlug);
  const category = next?.categories.some((item) => item.slug === filters.category)
    ? filters.category
    : "";

  return { ...filters, section: sectionSlug, category, fields, cursors: [] };
}

/** 分类是否属于当前分区（未选分区时都算有效）。 */
export function isApplicableField(
  fields: SectionField[],
  paramKey: string,
): boolean {
  const base = paramKey.replace(/\.(min|max)$/, "");
  return fields.some((field) => field.key === base);
}
