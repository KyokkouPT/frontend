import type { Section, SectionField } from "@kyokkou/contracts";

/**
 * 转种信息解析（URL fragment 预填上传表单）。
 *
 * 兼容两种格式：
 *
 * 1. **NexusPHP 格式**
 *    `upload.php#separator#<base64>`
 *    base64 解出来是 URL 编码的 `字段#linkstr#值#linkstr#字段#linkstr#值…`
 *    （注意分隔符是 `#linkstr#` 而不是 `#linksstr#`，实测确认）。
 *
 * 2. **本项目原生格式**
 *    `upload#<base64(JSON)>`，键名直接用表单字段名（`section`/`name`/`descr`/`meta`…）。
 *
 * 之所以放在客户端解析：fragment 不会被发送到服务器，
 * 所以只能在这里读 `location.hash`。
 *
 * 安全约束：
 * - 只做**预填**，绝不自动提交；用户仍要自己选文件、点提交。
 * - 所有值都会截断（短字段 255、描述 20000），并去掉控制字符。
 * - 未识别的字段不丢弃，统一收进描述末尾的「转种参考信息」块，
 *   满足「完整接收信息」的要求；已出现在描述里的值不重复追加。
 */

/** fragment 最大长度；正常转种链接几十 KB，超过这个量级基本是恶意或损坏。 */
const MAX_PAYLOAD_CHARS = 512 * 1024;
/** 短字段最大长度，与数据库列宽对齐。 */
const MAX_SHORT_VALUE = 255;
/** 描述等长文本上限。 */
const MAX_LONG_VALUE = 20_000;

/** NexusPHP 的字段分隔符（实测为 linkstr，不是 linksstr）。 */
const LINKSTR = "#linkstr#";

/** 长文本字段：这些字段的值可能很大，按长值截断。 */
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
  "youtube_url",
  "ptp_poster",
]);

/**
 * 字段别名：本项目字段 key → NexusPHP 侧可能的字段名。
 *
 * 只放「语义等价」的映射；不确定的宁可不映射，
 * 让值落到参考信息块里由用户判断，而不是猜错塞进表单。
 */
const FIELD_ALIASES: Record<string, string[]> = {
  resolution: ["standard_sel", "standard", "resolution"],
  source: ["medium_sel", "source_sel", "source"],
  codec: ["codec_sel", "codec"],
  audiocodec: ["audiocodec_sel", "audiocodec"],
  format: ["medium_sel", "format", "format_sel"],
  platform: ["platform_sel", "platform"],
  language: ["language_sel", "language"],
};

/**
 * 值别名：不同站点对同一概念的写法不同（H.264 / H264 / AVC / x264）。
 *
 * 只在**字段 key 匹配**时尝试，避免把「分辨率」的值按编码别名去乱配。
 * 映射到本项目选项时优先取本项已存在的选项名。
 */
const VALUE_ALIASES: Record<string, Record<string, string[]>> = {
  codec: {
    h264: ["x264", "H.264", "AVC"],
    avc: ["x264", "H.264"],
    h265: ["x265", "H.265", "HEVC"],
    hevc: ["x265", "H.265"],
    av1: ["AV1"],
  },
  audiocodec: {
    aac: ["AAC"],
    ac3: ["AC3"],
    dts: ["DTS"],
    flac: ["FLAC"],
  },
};

/** 已由专门逻辑消费、不再重复进参考块的键。 */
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
  format: "json" | "linkstr";
  fields: TransferFields;
};

export type TransferPrefill = {
  sectionSlug: string | null;
  categorySlug: string | null;
  name: string;
  description: string;
  tags: string[];
  meta: Record<string, string>;
  /** 成功映射到表单的字段数，用于提示。 */
  recognized: number;
  /** 未识别、已追加到描述末尾的字段名。 */
  unknownKeys: string[];
};

/** 去掉控制字符（保留换行与制表），并截断。 */
function clean(value: string, max: number): string {
  const stripped = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  return stripped.length > max ? stripped.slice(0, max) : stripped;
}

function safeUrlDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    // 存在未转义的 `%` 时整体解码会抛错，逐段容错处理。
    return text.replace(/%[0-9a-fA-F]{2}/g, (match) => {
      try {
        return decodeURIComponent(match);
      } catch {
        return match;
      }
    });
  }
}

/** 判断解出来的内容像不像文本；base64 解出乱码时说明猜错了格式。 */
function looksPrintable(text: string): boolean {
  if (text.length === 0) return false;
  let printable = 0;
  for (const char of text.slice(0, 512)) {
    const code = char.codePointAt(0) ?? 0;
    if (code === 9 || code === 10 || code === 13 || (code >= 0x20 && code !== 0x7f)) printable += 1;
  }
  return printable / Math.min(text.length, 512) > 0.9;
}

/**
 * 尝试按 base64（含 base64url、缺省 padding）解码。
 *
 * 用 `atob` + `TextDecoder` 而不是 `Buffer`：这段代码跑在浏览器里，
 * `Buffer` 不存在。两侧（浏览器/Node 24）都有 `atob`，便于同一份逻辑做单测。
 */
function tryBase64(input: string): string | null {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

/** 把 JSON 对象收敛成 `Record<string, string>`；嵌套对象（如 meta）单独处理。 */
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

    // meta 允许嵌套对象：展开成 meta.<key> 形式的扁平键。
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
function parseLinkStr(text: string): TransferFields | null {
  const tokens = text.split(LINKSTR);
  const output: TransferFields = {};

  // 交替取：偶数下标是字段名，奇数下标是值；落单的最后一项忽略。
  for (let index = 0; index + 1 < tokens.length; index += 2) {
    const key = clean(tokens[index] ?? "", 64).trim();
    if (key.length === 0) continue;
    const max = LONG_KEYS.has(key) ? MAX_LONG_VALUE : MAX_SHORT_VALUE;
    const value = clean(tokens[index + 1] ?? "", max);
    // 空值保留为空串：调用方据此区分「字段存在但为空」与「字段不存在」。
    output[key] = value;
  }

  return Object.keys(output).length > 0 ? output : null;
}

/**
 * 解析 `location.hash`。
 *
 * 支持：
 * - `#separator#<base64>`（NexusPHP）
 * - `#<base64>`（本项目）
 * - `#<JSON 原文>`（手工调试用）
 */
export function parseTransferHash(hash: string): TransferParseResult | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (raw.length === 0 || raw.length > MAX_PAYLOAD_CHARS) return null;

  // NexusPHP 在 base64 前面还有一段 `separator`，取最后一个 `#` 之后的内容。
  const candidate = (raw.includes("#") ? raw.split("#").filter((part) => part.length > 0).pop() : raw) ?? "";
  if (candidate.length === 0) return null;

  // 先按 base64 解；解不出可读文本时退回原文（支持直接贴 JSON）。
  const decoded = tryBase64(candidate);
  const text = decoded !== null && looksPrintable(decoded) ? safeUrlDecode(decoded) : safeUrlDecode(candidate);
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;

  if (trimmed.startsWith("{")) {
    try {
      const fields = normalizeJsonFields(JSON.parse(trimmed));
      if (fields) return { format: "json", fields };
    } catch {
      // 不是合法 JSON，继续按 NexusPHP 结构尝试。
    }
  }

  if (trimmed.includes(LINKSTR)) {
    const fields = parseLinkStr(trimmed);
    if (fields) return { format: "linkstr", fields };
  }

  return null;
}

/** 从标题里尝试识别分辨率/来源，作为字段匹配失败时的兜底。 */
function guessFromName(name: string): Record<string, string> {
  const guesses: Record<string, string> = {};
  const resolution = /\b(2160p|1080p|720p|480p)\b/i.exec(name);
  if (resolution) guesses.resolution = resolution[1]!;
  const source = /\b(UHD\s*BluRay|BluRay|WEB-DL|WEBRip|HDTV|DVDRip)\b/i.exec(name);
  if (source) guesses.source = source[1]!;
  const codec = /\b(x265|x264|AV1|H\.?265|H\.?264)\b/i.exec(name);
  if (codec) guesses.codec = codec[1]!.replace(/\./g, "");
  return guesses;
}

/** 值是否匹配字段选项（大小写与空白不敏感）。 */
function matchOption(field: SectionField, value: string): string | null {
  const target = value.trim().toLowerCase();
  if (target.length === 0) return null;

  const options = field.options ?? [];
  const exact = options.find((option) => option.toLowerCase() === target);
  if (exact) return exact;

  // 别名：H264/H.264/AVC 都指向本项目的 x264 选项
  const aliases = VALUE_ALIASES[field.key]?.[target] ?? [];
  for (const alias of aliases) {
    const found = options.find((option) => option.toLowerCase() === alias.toLowerCase());
    if (found) return found;
  }

  // 前缀兜底：`UHD BluRay` ↔ `UHD BluRay ` 这类只差空白的写法
  for (const option of options) {
    if (option.toLowerCase().startsWith(target) || target.startsWith(option.toLowerCase())) {
      return option;
    }
  }
  return null;
}

/**
 * 把解析出的字段映射成本项目上传表单的预填值。
 *
 * 分区推断：优先用显式 `section`；否则按「能匹配到多少个分区字段」打分选最高分。
 */
export function buildPrefill(fields: TransferFields, sections: Section[]): TransferPrefill {
  const explicitSection = (fields.section ?? "").trim();
  const rawName = (
    fields.name ??
    fields.torrentName ??
    fields.torrent_name ??
    ""
  ).trim();

  const guesses = guessFromName(rawName);

  /**
   * 解析某个分区字段的取值。
   *
   * 返回 `source`（实际取用的源字段名）是为了后面把该键从「未识别」里排除 ——
   * 否则 `codec_sel=H264` 映射成 `x264` 后，原文仍会被当成未识别内容重复塞进描述。
   */
  function resolveField(
    section: Section,
    field: SectionField,
  ): { value: string; source: string } | null {
    const candidates = [
      field.key,
      `${field.key}_sel`,
      `meta.${field.key}`,
      ...(FIELD_ALIASES[field.key] ?? []),
    ];

    for (const key of candidates) {
      const value = fields[key];
      if (value === undefined || value.trim().length === 0) continue;
      if (field.type === "select" || field.type === "multiselect") {
        const matched = matchOption(field, value);
        if (matched) return { value: matched, source: key };
        continue;
      }
      return { value: value.trim(), source: key };
    }

    // 兜底：从标题里猜（只对 select 字段做选项匹配）。
    const guessed = guesses[field.key];
    if (guessed) {
      if (field.type === "select" || field.type === "multiselect") {
        const matched = matchOption(field, guessed);
        if (matched) return { value: matched, source: `name:${field.key}` };
      } else {
        return { value: guessed, source: `name:${field.key}` };
      }
    }

    return null;
  }

  function scoreSection(section: Section): {
    score: number;
    meta: Record<string, string>;
    used: Set<string>;
  } {
    const meta: Record<string, string> = {};
    const used = new Set<string>();
    let score = 0;
    for (const field of section.fields) {
      const resolved = resolveField(section, field);
      if (resolved !== null) {
        meta[field.key] = resolved.value;
        used.add(resolved.source);
        score += 1;
      }
    }
    return { score, meta, used };
  }

  const scored = sections.map((section) => ({ section, ...scoreSection(section) }));

  const chosen =
    (explicitSection
      ? scored.find((item) => item.section.slug === explicitSection)
      : undefined) ??
    // 没有显式分区时，取字段命中最多且至少命中一个的分区
    scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score)[0] ??
    scored[0];

  const sectionSlug = chosen?.section.slug ?? null;
  const meta = chosen?.meta ?? {};
  /** 已被映射消费的源字段，不再进参考块。 */
  const consumed = chosen?.used ?? new Set<string>();

  // 分类：显式指定且存在于目标分区时才采用，否则让用户自己选（保留默认第一个）
  const explicitCategory = (fields.category ?? "").trim();
  const categorySlug =
    explicitCategory && chosen?.section.categories.some((item) => item.slug === explicitCategory)
      ? explicitCategory
      : null;

  // 标签：NexusPHP 的 labels，`0` 表示无标签
  const tags = (fields.labels ?? fields.tags ?? "")
    .split(/[,，、\s]+/)
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0 && tag !== "0")
    .slice(0, 8);

  // 描述：副标题 + 正文 + 未识别字段参考块
  const smallDescr = (fields.small_descr ?? "").trim();
  const body = (fields.descr ?? fields.description ?? "").trim();

  const parts: string[] = [];
  if (smallDescr) parts.push(`**${smallDescr}**`);
  if (body) parts.push(body);

  const referenceLines: string[] = [];
  const unknownKeys: string[] = [];

  for (const [key, value] of Object.entries(fields)) {
    if (CONSUMED_KEYS.has(key)) continue;
    if (key.startsWith("meta.")) continue;
    if (consumed.has(key)) continue;
    if (consumed.has(key.replace(/_sel$/, ""))) continue;
    if (Object.values(meta).some((metaValue) => metaValue === value)) continue;
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    // 布尔/占位式取值没有信息量，跳过
    if (trimmed === "0" || trimmed.toLowerCase() === "false" || trimmed === "-") continue;
    // 描述里已经包含就不重复追加
    if (body.includes(trimmed) || smallDescr.includes(trimmed)) continue;

    unknownKeys.push(key);
    referenceLines.push(`- **${key}**: ${trimmed}`);
    // 参考块总量也要有上限，避免描述被撑爆
    if (referenceLines.join("\n").length > MAX_LONG_VALUE) break;
  }

  if (referenceLines.length > 0) {
    parts.push(["**转种参考信息**", "", ...referenceLines].join("\n"));
  }

  const description = parts.join("\n\n").slice(0, MAX_LONG_VALUE);

  let recognized = Object.keys(meta).length;
  if (rawName) recognized += 1;
  if (description) recognized += 1;
  if (tags.length > 0) recognized += 1;

  return {
    sectionSlug,
    categorySlug,
    name: clean(rawName, MAX_SHORT_VALUE),
    description,
    tags,
    meta,
    recognized,
    unknownKeys,
  };
}
