/**
 * BBCode → Markdown 转换。
 *
 * 为什么要做：NexusPHP 站点的简介、种子描述几乎全是 BBCode
 * （`[b]`、`[quote]`、`[img]`、`[url=]`…）。转种过来的内容如果按纯 Markdown 渲染，
 * 用户会看到一堆方括号标签。
 *
 * 设计取舍：
 * 1. **转换而不是双渲染**：本站已有 `react-markdown`（且默认不渲染原始 HTML），
 *    把 BBCode 归一成 Markdown 就能复用同一套样式与安全边界，
 *    不用引入第二个渲染器或 `rehype-raw`。
 * 2. **只做无损映射**：`[u]`/`[size]`/`[color]`/`[font]` 这类 Markdown 没有对应语义的标签，
 *    去掉标签保留文字，而不是把内容也丢掉。
 * 3. **链接必须校验协议**：只允许 http/https，防止 `javascript:` / `data:` 注入。
 *    `react-markdown` 本身已挡掉大部分，但这里再挡一层，避免后续有人换成 `rehype-raw` 时失守。
 * 4. **幂等**：不含 BBCode 的纯 Markdown 原样返回，不会破坏现有内容。
 */

/** 允许出现在链接/图片里的协议。 */
const SAFE_PROTOCOL = /^https?:\/\//i;

function safeUrl(raw: string): string | null {
  const url = raw.trim();
  if (url.length === 0) return null;
  // 相对路径在 Markdown 里可用，但外站转来的内容一律要求绝对 http(s)。
  return SAFE_PROTOCOL.test(url) ? url : null;
}

/** 把多行文本每行加 `> ` 前缀。 */
function quoteLines(text: string): string {
  return text
    .split("\n")
    .map((line) => (line.trim().length === 0 ? ">" : `> ${line}`))
    .join("\n");
}

/**
 * 把 BBCode 转成等价的 Markdown。
 *
 * 纯函数，不依赖 DOM，便于单测。输入建议已按字段上限截断。
 */
export function bbcodeToMarkdown(input: string): string {
  if (typeof input !== "string" || input.length === 0) return "";
  // 快速路径：完全不含 BBCode 就直接返回，避免无谓的正则开销与误伤。
  if (!/\[[a-z]+(?:=[^\]]*)?\]/i.test(input)) return input;

  let text = input;

  // ---- 1. 保护代码块：内部的方括号不能被后续规则改写 ----
  const codeBlocks: string[] = [];
  text = text.replace(/\[(code|pre|php|mediainfo|nfo)\]([\s\S]*?)\[\/\1\]/gi, (_match, _tag, body: string) => {
    const index = codeBlocks.length;
    codeBlocks.push(body);
    return `\u0000CODE${String(index)}\u0000`;
  });

  // ---- 2. 引用块（允许 [quote=名字]）----
  text = text.replace(
    /\[quote(?:=([^\]]*))?\]([\s\S]*?)\[\/quote\]/gi,
    (_match, name: string | undefined, body: string) => {
      const prefix = name && name.trim().length > 0 ? `**${name.trim()}**\n` : "";
      return `\n\n${quoteLines(`${prefix}${body}`)}\n\n`;
    },
  );

  // ---- 3. 链接与图片 ----
  text = text.replace(
    /\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi,
    (_match, href: string, label: string) => {
      const url = safeUrl(href);
      if (!url) return label;
      const textLabel = label.trim().length > 0 ? label.trim() : url;
      // 标题里如果有方括号会破坏 Markdown 语法，转义掉。
      return `[${textLabel.replace(/[[\]]/g, "\\$&")}](${url})`;
    },
  );
  text = text.replace(/\[url\]([\s\S]*?)\[\/url\]/gi, (_match, href: string) => {
    const url = safeUrl(href);
    return url ? `[${url}](${url})` : href;
  });
  text = text.replace(
    /\[img(?:=[^\]]*)?\]([\s\S]*?)\[\/img\]/gi,
    (_match, href: string) => {
      const url = safeUrl(href);
      // 图片挂了不如给个可点链接，至少信息不丢。
      return url ? `![图片](${url})` : href;
    },
  );

  // ---- 4. 列表：`[list][*]a[*]b[/list]` ----
  text = text.replace(
    /\[list(=1)?\]([\s\S]*?)\[\/list\]/gi,
    (_match, ordered: string | undefined, body: string) => {
      const items = body
        .split(/\[\*\]/i)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      if (items.length === 0) return body;
      const marker = ordered ? "1." : "-";
      return `\n\n${items.map((item) => `${marker} ${item}`).join("\n")}\n\n`;
    },
  );

  // ---- 5. 行内样式 ----
  text = text.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, "**$1**");
  text = text.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, "*$1*");
  text = text.replace(/\[s\]([\s\S]*?)\[\/s\]/gi, "~~$1~~");
  text = text.replace(/\[del\]([\s\S]*?)\[\/del\]/gi, "~~$1~~");
  // Markdown 没有下划线语义：保留文字、去掉标签，避免出现裸露的 [u]。
  text = text.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, "$1");

  // ---- 6. 分隔线 ----
  text = text.replace(/\[hr\]/gi, "\n\n---\n\n");

  // ---- 7. 清掉剩余的已知标签（保留内容），如 [size] [color] [font] [center] [spoiler] ----
  text = text.replace(
    /\[\/?(?:size|color|font|center|left|right|align|spoiler|hide|free|flash|video|audio|table|tr|td|th|code|pre|list|indent|sup|sub|p|br)(?:=[^\]]*)?\]/gi,
    "",
  );
  // `[br]` 单独处理成换行
  text = text.replace(/\[br\]/gi, "\n");

  // ---- 8. 还原代码块 ----
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_match, index: string) => {
    const body = codeBlocks[Number(index)] ?? "";
    // 围栏长度要超过内容里最长的反引号串，否则会提前闭合。
    const longest = (body.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 0);
    const fence = "`".repeat(Math.max(3, longest + 1));
    return `\n${fence}\n${body.replace(/\n$/, "")}\n${fence}\n`;
  });

  return text;
}
