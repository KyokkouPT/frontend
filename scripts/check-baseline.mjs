#!/usr/bin/env node
/**
 * baseline-ui 静态合规检查。
 *
 *   node scripts/check-baseline.mjs
 *
 * 扫源码 + 构建产物（先 pnpm build 才会检查产物）。任何 FAIL 都以非 0 退出，
 * 可以直接挂到 CI 或 pre-commit。
 *
 * 与 demoui2/scripts/check-baseline.mjs 同源；两边的规则应该保持一致，
 * 改一边记得同步另一边。
 */
import fs from "node:fs";
import path from "node:path";

const NL = String.fromCharCode(10);
const ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_DIRS = ["app", "components", "lib"];
const SOURCE_EXT = new Set([".ts", ".tsx", ".css"]);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "dist", "out"].includes(entry.name)) continue;
      walk(full, out);
    } else if (SOURCE_EXT.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

const files = SCAN_DIRS.flatMap((dir) => walk(path.join(ROOT, dir)));

/** [编号, 说明, 正则, 修复建议] */
const RULES = [
  ["V-04", "任意像素字号（应使用 @theme 的字号档）", /text-\[[0-9.]+px\]/g, "text-[13px] → text-sm"],
  ["V-15", "任意 letter-spacing（baseline: 不要改字距）", /tracking-\[[^\]]*\]|tracking-(tight|wide|wider)/g, "删除该 class"],
  ["V-06", "任意 z-index（应使用 --z-* 命名梯子）", /\bz-\[[^\]]*\]/g, "z-[300] → z-(--z-progress)"],
  ["V-23", "写死的控件高度（应使用 --control-h token）", /\bh-\[3[0-9]px\]/g, "h-[34px] → h-(--control-h-md)"],
  ["V-24", "任意圆角（应使用 --radius-* 档）", /rounded-\[[0-9.]+px\]/g, "rounded-[4px] → rounded-xs"],
  ["V-25", "任意图标尺寸（应使用 size-4/5/6）", /size-\[1[0-9]px\]/g, "size-[15px] → size-4"],
  ["V-05", "h-screen / min-h-screen（应用 dvh）", /\b(?:min-)?h-screen\b/g, "min-h-screen → min-h-dvh"],
  ["V-13", "硬编码遮罩色（应用 --color-scrim）", /bg-black\/[0-9]+/g, "bg-black/45 → bg-scrim"],
  ["V-18", "动画布局属性", /transition-\[[^\]]*\b(?:width|height|top|left|margin|padding)\b[^\]]*\]/g, "改用 transform"],
  ["V-07", "原生 confirm/prompt（应用 ConfirmDialog）", /window\.(?:confirm|prompt)\s*\(/g, "换成 components/ui/confirm-dialog"],
  ["V-22", "filter 提亮（baseline: 不要用发光当主交互反馈）", /hover:brightness-/g, "改用 accent-hover"],
];

/**
 * 判断某个偏移是否落在注释里。
 * 文档注释常写「旧写法」的反例（例如说明某属性为何被替换掉），
 * 这些不该算违规 —— 否则只能把说明删掉，反而丢失了"为什么这样做"的上下文。
 */
function inComment(src, at) {
  const lineStart = src.lastIndexOf(NL, at) + 1;
  const beforeOnLine = src.slice(lineStart, at);
  if (beforeOnLine.includes("//")) return true;

  const blockStart = src.lastIndexOf("/*", at);
  if (blockStart === -1) return false;
  const blockEnd = src.indexOf("*/", blockStart);
  return blockEnd === -1 || blockEnd > at;
}

const report = [];
let failures = 0;

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split("\n");
  for (const [id, title, regex, fix] of RULES) {
    for (const match of source.matchAll(regex)) {
      const index = source.slice(0, match.index ?? 0).split("\n").length;
      const line = (lines[index - 1] ?? "").trim();
      // 注释/文档字符串里写的反例不算违规
      if (/^(\/\/|\*|\/\*)/.test(line)) continue;
      if (file.endsWith("globals.css") && /^\s*(\/\*|\*)/.test(line)) continue;
      report.push({ id, title, where: `${path.relative(ROOT, file)}:${index}`, found: match[0], fix, line: line.slice(0, 100) });
      failures += 1;
    }
  }
}

// ---- 结构类检查 ----
const read = (rel) => {
  const p = path.join(ROOT, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
};

const STRUCTURAL = [
  ["V-01", "cn 必须用 clsx + tailwind-merge", () => {
    const cn = read("lib/cn.ts");
    return cn.includes("twMerge") && cn.includes("clsx");
  }],
  ["V-09", "焦点环必须由全局 :focus-visible 统一给出", () =>
    /:where\([^)]*\):focus-visible\s*\{/.test(read("app/globals.css"))],
  ["V-16", "tabular-nums 必须在 base 层统一", () => read("app/globals.css").includes("tabular-nums")],
  ["V-17", "标题/正文换行规则必须在 base 层统一", () =>
    read("app/globals.css").includes("text-wrap: balance") && read("app/globals.css").includes("text-wrap: pretty")],
  ["V-11", "不得存在手搓的 role=switch 组件", () => !fs.existsSync(path.join(ROOT, "components/ui/switch.tsx"))],
  ["V-08", "确认框必须基于原生 <dialog>", () => read("components/ui/confirm-dialog.tsx").includes("showModal()")],
  ["V-08", "确认框必须处理 Tab 回绕", () => read("components/ui/confirm-dialog.tsx").includes("useDialogFocusLoop")],
];

for (const [id, title, fn] of STRUCTURAL) {
  let ok = false;
  try {
    ok = Boolean(fn());
  } catch {
    ok = false;
  }
  if (!ok) {
    report.push({ id, title, where: "(结构检查)", found: "", fix: "", line: "" });
    failures += 1;
  }
}

// ---- 构建产物检查（可选）----
const cssDir = path.join(ROOT, ".next", "static");
function findCss(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) findCss(full, out);
    else if (entry.name.endsWith(".css")) out.push(full);
  }
  return out;
}
const cssFiles = findCss(cssDir);
for (const file of cssFiles) {
  const css = fs.readFileSync(file, "utf8");
  const PRODUCT = [
    ["V-15", "产物里不得出现 tracking-*", /\.tracking-\\/],
    ["V-06", "产物里不得出现任意 z-[..]", /\.z-\\\[/],
    ["V-05", "产物里不得出现 h-screen", /\.(?:min-)?h-screen\{/],
    ["V-22", "产物里不得出现 hover:brightness", /hover\\:brightness/],
  ];
  for (const [id, title, regex] of PRODUCT) {
    if (regex.test(css)) {
      report.push({ id, title, where: path.relative(ROOT, file), found: "", fix: "检查是否在注释里写了反例 class 名", line: "" });
      failures += 1;
    }
  }
}

if (failures === 0) {
  console.log("\nbaseline-ui 合规检查：通过\n");
  console.log(`  扫描 ${String(files.length)} 个源文件 · ${String(RULES.length)} 条规则 + ${String(STRUCTURAL.length)} 条结构检查`);
  console.log(`  构建产物 CSS：${cssFiles.length > 0 ? `已检查 ${String(cssFiles.length)} 个文件` : "跳过（先 pnpm build 会一并检查）"}\n`);
  process.exit(0);
}

console.log(`\nbaseline-ui 合规检查：${String(failures)} 项不通过\n`);
for (const item of report) {
  console.log(`  [${item.id}] ${item.title}`);
  console.log(`     位置 ${item.where}`);
  if (item.found) console.log(`     命中 ${item.found}`);
  if (item.line) console.log(`     代码 ${item.line}`);
  if (item.fix) console.log(`     建议 ${item.fix}`);
  console.log();
}
process.exit(1);
