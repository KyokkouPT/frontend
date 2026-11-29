import type { Section, SectionField } from "@kyokkou/contracts";

/**
 * 转种信息解析（URL fragment 预填上传表单）。
 *
 * 支持两种**显式声明**的格式，不做格式嗅探：
 *
 * 1. **NexusPHP 格式**（以 `separator#` 开头）
 *    `upload.php#separator#<base64>`
 *    base64 解出来是 URL 编码的 `字段#linkstr#值#linkstr#字段#linkstr#值…`
 *    （分隔符实测为 `#linkstr#`，且是「字段/值」交替）。
 *
 * 2. **本项目原生格式**（其它情况一律按此处理）
 *    `upload#<base64(JSON)>`，键名直接用表单字段名。
 *
 * 设计原则：**不猜测、不推断、不兜底**。
 * - 不认识的字段不映射，原样收进「转种参考信息」；
 * - 选项型字段的值不在候选清单里就不填，不按前缀/别名硬凑；
 * - 未显式给出 `section` 就不动分区，也不猜字段归属；
 * - 格式不对就明确报错，不尝试另一种解码方式。
 *
 * 放在客户端解析是因为 fragment 不会发送到服务器。
 */

/**
 * fragment 最大长度。
 *
 * 纯文本转种几十 KB 足够；内嵌 .torrent（上传上限 5MB，base64 后约 6.7MB）
 * 时放宽到 8MB。超过即视为损坏或不合法。
 */
const MAX_PAYLOAD_CHARS = 8 * 1024 * 1024;

/** .torrent 的 base64 上限：与后端 5MB 上传上限对齐（base64 膨胀约 4/3）。 */
const MAX_TORRENT_BASE64 = 7 * 1024 * 1024;

/** 短字段最大长度，与数据库列宽对齐。 */
const MAX_SHORT_VALUE = 255;
/** 长文本字段上限。 */
const MAX_LONG_VALUE = 20_000;

/** NexusPHP 的字段分隔符。 */
const LINKSTR = "#linkstr#";
/** NexusPHP 的 fragment 前缀。 */
const NEXUS_PREFIX = "separator#";

/** 值可能很大的字段，按长值截断。 */
const LONG_KEYS = new Set([
  "descr",
  "description",
  "full_mediainfo",
  "mediainfo_cmct",
  "multi_mediainfo",
  "comparisons",
  "version_info",
  "log_info",
  "tracklist",
  "edition_info",
  "animate_info",
  "imgs_cmct",
  "images",
  "subtitles",
  "torrent_url",
]);

/**
 * 字段名映射：本项目字段 key → NexusPHP 侧的字段名。
 *
 * 这是**固定的格式适配表**（对已知外部格式的显式声明），不是推断。
 * 只做名字对应；值仍要求与原字段选项完全一致才会填入。
 */
const NEXUS_FIELD_NAMES: Record<string, string[]> = {
  resolution: ["standard_sel"],
  source: ["medium_sel", "source_sel"],
  codec: ["codec_sel"],
  audiocodec: ["audiocodec_sel"],
  format: ["medium_sel"],
  platform: ["platform_sel"],
  language: ["language_sel"],
};

/** 已由专门逻辑消费、不再进参考块的键。 */
const CONSUMED_KEYS = new Set([
  "name",
  "torrentName",
  "torrent_name",
  "small_descr",
  "descr",
  "description",
  "labels",
  "section",
  "category",
]);

export type TransferFields = Record<string, string>;

export type TransferParseResult = {
  format: "json" | "nexus";
  fields: TransferFields;
  /**
   * 内嵌的 .torrent 文件。
   *
   * NexusPHP 的转种链接不带文件；我方格式允许内嵌，
   * 打开页面时输入框里就已经有文件（发布仍由用户点）。
   */
  torrent?: { base64: string; name: string };
};

export type TransferPrefill = {
  /** 只有 payload 显式给出且存在时才非 null，否则不改动当前分区。 */
  sectionSlug: string | null;
  categorySlug: string | null;
  name: string;
  description: string;
  tags: string[];
  meta: Record<string, string>;
  /** 成功映射到表单的字段数（用于提示，不代表"猜"过）。 */
  recognized: number;
  /** 未识别、已追加到描述末尾的字段名。 */
  unknownKeys: string[];
  /** payload 没有显式声明分区时置 true，用于提示用户手动选择。 */
  needsSection: boolean;
};

/** 去掉控制字符（保留换行与制表），并截断。 */
function clean(value: string, max: number): string {
  const stripped = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  return stripped.length > max ? stripped.slice(0, max) : stripped;
}

/** URL 解码；格式非法时返回 null（不逐段容错，避免掩盖坏数据）。 */
function urlDecode(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/**
 * 标准 base64 解码（同时接受 base64url 的 `-`/`_` 写法）。
 *
 * 这是一次确定性解码：失败即返回 null，不会退回去尝试别的编码。
 */
function decodeBase64(input: string): string | null {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  if (normalized.length === 0) return null;
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return null;
  }
}

/** 把 JSON 对象收敛成 `Record<string, string>`；`meta` 嵌套展开为 `meta.<key>`。 */
function normalizeJsonFields(input: unknown): TransferFields | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const output: TransferFields = {};

  for (const [rawKey, rawValue] of Object.entries(input as Record<string, unknown>)) {
    const key = clean(rawKey, 64);
    if (key.length === 0) continue;

    if (typeof rawValue === "string" || typeof rawValue === "number" || typeof rawValue === "boolean") {
      const max = LONG_KEYS.has(key) ? MAX_LONG_VALUE : MAX_SHORT_VALUE;
      const text = clean(String(rawValue), max);
      if (text.length > 0) output[key] = text;
      continue;
    }

    if (key === "meta" && typeof rawValue === "object" && rawValue !== null && !Array.isArray(rawValue)) {
      for (const [metaKey, metaValue] of Object.entries(rawValue as Record<string, unknown>)) {
        if (typeof metaValue !== "string" && typeof metaValue !== "number" && typeof metaValue !== "boolean") {
          continue;
        }
        const flatKey = `meta.${clean(metaKey, 32)}`;
        const text = clean(String(metaValue), MAX_SHORT_VALUE);
        if (text.length > 0) output[flatKey] = text;
      }
    }
  }

  return Object.keys(output).length > 0 ? output : null;
}

/** NexusPHP 的 `字段#linkstr#值#linkstr#…` 交替结构。 */
function parseNexusFields(text: string): TransferFields | null {
  const tokens = text.split(LINKSTR);
  const output: TransferFields = {};

  for (let index = 0; index + 1 < tokens.length; index += 2) {
    const key = clean(tokens[index] ?? "", 64).trim();
    if (key.length === 0) continue;
    const max = LONG_KEYS.has(key) ? MAX_LONG_VALUE : MAX_SHORT_VALUE;
    // 空值保留为空串：调用方据此区分「字段存在但为空」与「字段不存在」。
    output[key] = clean(tokens[index + 1] ?? "", max);
  }

  return Object.keys(output).length > 0 ? output : null;
}

/**
 * 从字段里取出内嵌的 .torrent。
 *
 * 接受 `torrent` 或 `torrent_b64` 两个**约定好的键名**。
 * 取出后从 fields 删除，避免被当成「未识别字段」塞进描述。
 */
export function extractTorrent(fields: TransferFields): { base64: string; name: string } | null {
  const key = ["torrent", "torrent_b64"].find((candidate) => {
    const value = fields[candidate];
    return typeof value === "string" && value.length > 0;
  });
  if (!key) return null;

  const base64 = (fields[key] ?? "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  const rawName = (fields.torrent_name ?? fields.torrentName ?? "").trim();
  const name = rawName.length > 0 ? rawName.slice(0, 200) : "transfer.torrent";

  delete fields[key];
  delete fields.torrent_b64;
  delete fields.torrent_name;
  delete fields.torrentName;

  if (base64.length === 0 || base64.length > MAX_TORRENT_BASE64) return null;
  return { base64, name };
}

/** 把 base64 还原成字节，用于构造 File。失败返回 null。 */
export function base64ToBytes(base64: string): Uint8Array | null {
  const normalized = base64.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * 解析 `location.hash`。
 *
 * 格式由前缀显式决定，不做嗅探：
 * - `#separator#<base64>` → NexusPHP
 * - `#<base64>` → 本项目 JSON
 *
 * 任一环节失败返回 null，由调用方给出明确提示。
 */
export function parseTransferHash(hash: string): TransferParseResult | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (raw.length === 0 || raw.length > MAX_PAYLOAD_CHARS) return null;

  const isNexus = raw.startsWith(NEXUS_PREFIX);
  const payload = isNexus ? raw.slice(NEXUS_PREFIX.length) : raw;
  if (payload.length === 0) return null;

  const decoded = decodeBase64(payload);
  if (decoded === null) return null;

  const text = isNexus ? urlDecode(decoded) : decoded;
  if (text === null) return null;

  const trimmed = text.trim();
  if (trimmed.length === 0) return null;

  if (isNexus) {
    const fields = parseNexusFields(trimmed);
    return fields ? { format: "nexus", fields } : null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  const fields = normalizeJsonFields(parsed);
  if (!fields) return null;

  const torrent = extractTorrent(fields);
  return torrent ? { format: "json", fields, torrent } : { format: "json", fields };
}

/**
 * 把解析出的字段映射成本项目上传表单的预填值。
 *
 * 只有 payload 显式给出 `section` 时才映射分区字段；否则不动分区，
 * 所有字段值原样进参考块，并提示用户手动选择。
 */
export function buildPrefill(fields: TransferFields, sections: Section[]): TransferPrefill {
  const explicitSection = (fields.section ?? "").trim();
  const section = explicitSection
    ? (sections.find((item) => item.slug === explicitSection) ?? null)
    : null;

  const meta: Record<string, string> = {};
  /** 已被映射消费的源字段，不再进参考块。 */
  const consumed = new Set<string>();

  if (section) {
    for (const field of section.fields) {
      const resolved = resolveField(fields, field);
      if (resolved === null) continue;
      meta[field.key] = resolved.value;
      consumed.add(resolved.source);
    }
  }

  const rawName = (fields.name ?? "").trim();
  const name = clean(rawName, MAX_SHORT_VALUE);

  // 分类：显式指定且属于目标分区时才采用。
  const explicitCategory = (fields.category ?? "").trim();
  const categorySlug =
    section && explicitCategory && section.categories.some((item) => item.slug === explicitCategory)
      ? explicitCategory
      : null;

  // 标签：NexusPHP 的 labels，`0` 表示无标签。
  const tags = (fields.labels ?? "")
    .split(/[,，、\s]+/)
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0 && tag !== "0")
    .slice(0, 8);

  const smallDescr = (fields.small_descr ?? "").trim();
  const body = (fields.descr ?? "").trim();

  const parts: string[] = [];
  if (smallDescr) parts.push(`**${smallDescr}**`);
  if (body) parts.push(body);

  const referenceLines: string[] = [];
  const unknownKeys: string[] = [];

  for (const [key, value] of Object.entries(fields)) {
    if (CONSUMED_KEYS.has(key)) continue;
    if (key.startsWith("meta.")) continue;
    if (consumed.has(key)) continue;
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    if (trimmed === "0" || trimmed.toLowerCase() === "false" || trimmed === "-") continue;
    if (body.includes(trimmed) || smallDescr.includes(trimmed)) continue;

    unknownKeys.push(key);
    referenceLines.push(`- **${key}**: ${trimmed}`);
    if (referenceLines.join("\n").length > MAX_LONG_VALUE) break;
  }

  if (referenceLines.length > 0) {
    parts.push(["**转种参考信息**", "", ...referenceLines].join("\n"));
  }

  const description = parts.join("\n\n").slice(0, MAX_LONG_VALUE);

  let recognized = Object.keys(meta).length;
  if (name) recognized += 1;
  if (description) recognized += 1;
  if (tags.length > 0) recognized += 1;

  return {
    sectionSlug: section?.slug ?? null,
    categorySlug,
    name,
    description,
    tags,
    meta,
    recognized,
    unknownKeys,
    needsSection: section === null,
  };
}

/**
 * 解析单个分区字段的取值。
 *
 * 取值来源按固定顺序：字段 key、`<key>_sel`、`meta.<key>`、NexusPHP 字段名映射表。
 * 命中第一个非空值即采用；**不做前缀/别名/标题推断**。
 *
 * 选项型字段要求值与原选项**完全一致**（区分大小写之外的差异一律不认），
 * 不一致就当没填，值会进参考块。
 */
function resolveField(
  fields: TransferFields,
  field: SectionField,
): { value: string; source: string } | null {
  const candidates = [
    field.key,
    `${field.key}_sel`,
    `meta.${field.key}`,
    ...(NEXUS_FIELD_NAMES[field.key] ?? []),
  ];

  for (const key of candidates) {
    const raw = fields[key];
    if (raw === undefined) continue;
    const value = raw.trim();
    if (value.length === 0) continue;

    if (field.type === "select" || field.type === "multiselect") {
      // 只忽略大小写差异，不做前缀/别名/语义匹配：`1080P` 视为 `1080p`，
      // 但 `H265` 不会被当成 `x265`（两者是不同概念）。
      const options = field.options ?? [];
      const matched = options.find((option) => option.toLowerCase() === value.toLowerCase());
      if (!matched) continue;
      return { value: matched, source: key };
    }

    return { value, source: key };
  }

  return null;
}
