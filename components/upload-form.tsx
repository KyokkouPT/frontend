"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Section, UploadResponse } from "@kyokkou/contracts";
import { ApiClientError, apiUpload } from "@/lib/api/client";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";
import { base64ToBytes, buildPrefill, parseTransferHash } from "@/lib/upload-transfer";

const MAX_BYTES = 5 * 1024 * 1024;

/** 文件体积展示；转种载入的文件没有走浏览器选择，用户看不到大小。 */
function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export function UploadForm({ sections }: { sections: Section[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [sectionSlug, setSectionSlug] = useState(sections[0]?.slug ?? "");
  const [categorySlug, setCategorySlug] = useState(sections[0]?.categories[0]?.slug ?? "");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [promo, setPromo] = useState("none");
  const [zeroBonus, setZeroBonus] = useState(false);
  const [tags, setTags] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [transferNotice, setTransferNotice] = useState<string | null>(null);
  const [transferFileName, setTransferFileName] = useState<string | null>(null);
  const appliedHash = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * 把 File 挂到表单上。
   *
   * 两件事都要做：
   * 1. 写 React state —— 提交时用的是它；
   * 2. 写 DOM `input.files` —— 否则原生控件仍显示"未选择文件"，
   *    用户会以为没转成功。
   *
   * 用 `DataTransfer` 赋值是浏览器允许的程序化设置文件的方式，
   * auto_feed_js 这类油猴脚本也是同一套路。
   */
  const attachFile = useCallback((next: File) => {
    setFile(next);
    setTransferFileName(next.name);
    const input = fileInputRef.current;
    if (!input) return;
    try {
      const container = new DataTransfer();
      container.items.add(next);
      input.files = container.files;
    } catch {
      // 极少数环境不允许程序化赋值；state 里已有文件，提交不受影响。
    }
  }, []);

  /** 从 base64 还原并挂上；返回是否成功。 */
  const attachBase64 = useCallback(
    (base64: string, name: string): boolean => {
      const bytes = base64ToBytes(base64);
      if (!bytes || bytes.length === 0) return false;
      const next = new File([new Uint8Array(bytes)], name, {
        type: "application/x-bittorrent",
      });
      attachFile(next);
      return true;
    },
    [attachFile],
  );

  /**
   * 从 URL fragment 预填表单（转种）。
   *
   * fragment 不会发给服务器，只能在客户端读。只预填、不自动提交；
   * 用户仍需自己选 .torrent 文件并点提交。
   *
   * 两个触发点：
   * 1. 首次挂载（从站外点链接过来）；
   * 2. `hashchange` —— 用户在本页地址栏粘贴带 fragment 的链接时，
   *    浏览器只做同文档导航、不重载页面，只靠 effect 不会生效（实测踩到）。
   *
   * 用 ref 记录已应用的 hash：既避免 strict mode 重复应用，
   * 也避免同一份 payload 反复覆盖用户后续的手工修改。
   */
  const applyTransfer = useCallback(() => {
    const hash = window.location.hash;
    if (hash.length === 0 || appliedHash.current === hash) return;
    appliedHash.current = hash;

    const parsed = parseTransferHash(hash);
    if (!parsed) {
      setTransferNotice("链接里的转种信息无法解析，已忽略。请确认链接完整。");
      return;
    }

    const prefill = buildPrefill(parsed.fields, sections);

    if (prefill.sectionSlug) {
      setSectionSlug(prefill.sectionSlug);
      const target = sections.find((item) => item.slug === prefill.sectionSlug);
      setCategorySlug(prefill.categorySlug ?? target?.categories[0]?.slug ?? "");
    }
    if (prefill.name) setName(prefill.name);
    if (prefill.description) setDescription(prefill.description);
    if (prefill.tags.length > 0) setTags(prefill.tags.join(","));
    if (Object.keys(prefill.meta).length > 0) setFieldValues(prefill.meta);

    const parts: string[] = [];
    if (parsed.torrent) {
      if (attachBase64(parsed.torrent.base64, parsed.torrent.name)) {
        parts.push(`已载入种子文件 ${parsed.torrent.name}`);
      } else {
        parts.push("链接里的种子文件无法解析，请手动选择");
      }
    }
    if (prefill.needsSection) {
      // 链接没声明分区时不猜，也不动当前选择。
      parts.push("链接未声明分区，请手动选择分区与分类");
    }
    if (prefill.recognized > 0) parts.push(`已预填 ${String(prefill.recognized)} 项`);
    if (prefill.unknownKeys.length > 0) {
      parts.push(
        `${String(prefill.unknownKeys.length)} 项未识别内容（${prefill.unknownKeys
          .slice(0, 5)
          .join("、")}${prefill.unknownKeys.length > 5 ? "…" : ""}）已附在描述末尾`,
      );
    }
    setTransferNotice(
      parts.length > 0 ? `${parts.join("；")}。请核对后再提交。` : "链接里没有可预填的字段。",
    );
  }, [sections, attachBase64]);

  useEffect(() => {
    applyTransfer();
    window.addEventListener("hashchange", applyTransfer);
    return () => window.removeEventListener("hashchange", applyTransfer);
  }, [applyTransfer]);

  /**
   * 外部脚本接口：`kyokkou:transfer`。
   *
   * 油猴脚本拿不到我们的 React state，但可以派发事件。
   * 支持三种 detail：
   * - `{ file: File }`：直接把 File 传进来；
   * - `{ base64, name }`：传 base64；
   * - `{ fields: {...}, file? }`：同时预填字段。
   *
   * 事件是**同页脚本**才能派发的，跨域页面无法伪造，
   * 且这里只预填、不提交，用户仍需自己点发布。
   */
  useEffect(() => {
    function onTransfer(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "object" || detail === null) return;
      const payload = detail as { file?: unknown; base64?: unknown; name?: unknown; fields?: unknown };

      if (payload.file instanceof File) {
        attachFile(payload.file);
        setTransferNotice(`已载入种子文件 ${payload.file.name}。请核对后再提交。`);
      } else if (typeof payload.base64 === "string") {
        const ok = attachBase64(
          payload.base64,
          typeof payload.name === "string" && payload.name.length > 0 ? payload.name : "transfer.torrent",
        );
        setTransferNotice(
          ok ? `已载入种子文件 ${String(payload.name ?? "transfer.torrent")}。请核对后再提交。` : "传入的种子文件无法解析。",
        );
      }

      if (typeof payload.fields === "object" && payload.fields !== null) {
        const fields = payload.fields as Record<string, unknown>;
        const text = (key: string) => (typeof fields[key] === "string" ? (fields[key] as string) : undefined);
        const section = text("section");
        if (section && sections.some((item) => item.slug === section)) {
          setSectionSlug(section);
          const target = sections.find((item) => item.slug === section);
          setCategorySlug(text("category") ?? target?.categories[0]?.slug ?? "");
          setFieldValues({});
        }
        if (text("name")) setName(text("name")!);
        if (text("description")) setDescription(text("description")!);
        if (text("tags")) setTags(text("tags")!);
      }
    }

    window.addEventListener("kyokkou:transfer", onTransfer);
    return () => window.removeEventListener("kyokkou:transfer", onTransfer);
  }, [attachBase64, attachFile, sections]);

  const section = sections.find((item) => item.slug === sectionSlug);
  const categories = section?.categories ?? [];
  const fields = section?.fields ?? [];

  function changeSection(slug: string) {
    const next = sections.find((item) => item.slug === slug);
    setSectionSlug(slug);
    setCategorySlug(next?.categories[0]?.slug ?? "");
    setFieldValues({});
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!file) {
      setError("请选择 .torrent 文件");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("种子文件不能超过 5MB");
      return;
    }

    setPending(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("section", sectionSlug);
      form.set("category", categorySlug);
      form.set("name", name);
      form.set("description", description);
      form.set("promo", promo);
      form.set("zero_bonus", zeroBonus ? "true" : "false");
      form.set("tags", tags);
      form.set("meta", JSON.stringify(fieldValues));

      const result = await apiUpload<UploadResponse>("/api/v1/torrents", form);
      router.push(`/me?uploaded=${result.status}&id=${String(result.id)}`);
      router.refresh();
    } catch (uploadError) {
      setError(
        uploadError instanceof ApiClientError
          ? (uploadError.fields?.[0]?.message ?? uploadError.message)
          : "上传失败，请稍后重试",
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6">
      <Panel title="种子文件" description="最大 5MB；info_hash 重复会被拒绝">
        <Field label=".torrent 文件" htmlFor="upload-file" required hint="上传后服务端会解析文件树与 info_hash">
          <Input
            id="upload-file"
            ref={fileInputRef}
            type="file"
            accept=".torrent,application/x-bittorrent"
            required
            onChange={(event) => {
              const picked = event.target.files?.[0] ?? null;
              setFile(picked);
              setTransferFileName(null);
            }}
            className="h-auto py-2"
          />
          {transferFileName && (
            <p className="mt-1 text-xs text-ok">
              已载入：<b className="font-mono">{transferFileName}</b>
              {file !== null && `（${formatFileSize(file.size)}）`}
            </p>
          )}
        </Field>
      </Panel>

      <Panel title="基本信息">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="分区" htmlFor="upload-section" required>
            <Select
              id="upload-section"
              value={sectionSlug}
              onChange={(event) => changeSection(event.target.value)}
              required
            >
              {sections.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="分类" htmlFor="upload-category" required>
            <Select
              id="upload-category"
              value={categorySlug}
              onChange={(event) => setCategorySlug(event.target.value)}
              required
            >
              {categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="标题" htmlFor="upload-name" className="sm:col-span-2" hint="留空则使用 .torrent 里的 name">
            <Input
              id="upload-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如 Dune.Part.Two.2024.2160p.UHD.BluRay.x265-GROUP"
            />
          </Field>

          <Field label="促销" htmlFor="upload-promo">
            <Select id="upload-promo" value={promo} onChange={(event) => setPromo(event.target.value)}>
              <option value="none">无</option>
              <option value="free">免费</option>
              <option value="2x">双倍上传</option>
              <option value="50">五折</option>
              <option value="30">三折</option>
            </Select>
          </Field>

          <Field label="标签" htmlFor="upload-tags" hint="逗号分隔，最多 8 个">
            <Input
              id="upload-tags"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="中字,HDR"
            />
          </Field>

          <Field label="零魔种子" htmlFor="upload-zero-bonus" hint="做种魔力权重 0.2；与免费促销独立">
            <label className="flex h-10 items-center gap-2 text-sm md:h-(--control-h-md)">
              <input
                id="upload-zero-bonus"
                type="checkbox"
                checked={zeroBonus}
                onChange={(event) => setZeroBonus(event.target.checked)}
              />
              标记为独立零魔种子
            </label>
          </Field>

          <Field label="描述" htmlFor="upload-description" className="sm:col-span-2" hint="支持 Markdown">
            <Textarea
              id="upload-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="规格、来源、字幕、修复说明等；支持 Markdown"
            />
          </Field>
        </div>
      </Panel>

      {fields.length > 0 && (
        <Panel
          title={`${section?.name ?? ""}分区字段`}
          description={section?.charter?.naming ? `命名规范：${section.charter.naming}` : "由分区配置驱动"}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((fieldDef) => (
              <Field
                key={fieldDef.key}
                label={fieldDef.label}
                htmlFor={`upload-field-${fieldDef.key}`}
                required={fieldDef.required}
                hint={fieldDef.hint}
              >
                {fieldDef.type === "select" && fieldDef.options ? (
                  <Select
                    id={`upload-field-${fieldDef.key}`}
                    value={fieldValues[fieldDef.key] ?? ""}
                    onChange={(event) =>
                      setFieldValues((previous) => ({ ...previous, [fieldDef.key]: event.target.value }))
                    }
                    required={fieldDef.required}
                  >
                    <option value="">请选择</option>
                    {fieldDef.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    id={`upload-field-${fieldDef.key}`}
                    value={fieldValues[fieldDef.key] ?? ""}
                    onChange={(event) =>
                      setFieldValues((previous) => ({ ...previous, [fieldDef.key]: event.target.value }))
                    }
                    required={fieldDef.required}
                  />
                )}
              </Field>
            ))}
          </div>
        </Panel>
      )}

      {transferNotice && <Notice tone="info">{transferNotice}</Notice>}
      {error && <Notice tone="warn">{error}</Notice>}

      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "提交中…" : "提交发布"}
        </Button>
        <p className="text-xs text-fg-2">
          默认进入待审队列；Staff 权限或达到可信门限的发布者会直接通过。
        </p>
      </div>
    </form>
  );
}
