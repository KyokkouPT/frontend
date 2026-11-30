"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MySpeedResponse } from "@kyokkou/contracts";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Button } from "./ui/button";
import { Field, Select } from "./ui/field";
import { Notice } from "./notice";
import { Panel } from "./ui/panel";

/**
 * 带宽档位申报。
 *
 * **只是申报，不是限速**：Tracker 无法给客户端限速，
 * 这里的档位用于展示与统计。页面里明确写出这一点，避免用户以为选完就被限速。
 */
export function SpeedPanel({ initial }: { initial: MySpeedResponse }) {
  const router = useRouter();
  const [uploadId, setUploadId] = useState(initial.upload === null ? "" : String(initial.upload.id));
  const [downloadId, setDownloadId] = useState(
    initial.download === null ? "" : String(initial.download.id),
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(): Promise<void> {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch<{ ok: true }>("/api/v1/me/speed", {
        method: "PUT",
        body: JSON.stringify({
          upload_speed_id: uploadId === "" ? null : Number(uploadId),
          download_speed_id: downloadId === "" ? null : Number(downloadId),
        }),
      });
      setMessage("已保存");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? (caught.fields?.[0]?.message ?? caught.message)
          : "保存失败，请稍后重试",
      );
    } finally {
      setPending(false);
    }
  }

  if (initial.options.upload.length === 0 && initial.options.download.length === 0) {
    return null;
  }

  return (
    <Panel
      title="带宽档位"
      description="自己申报，仅用于展示与统计 —— 不会限速（Tracker 没有限速能力）"
    >
      {message && <Notice tone="info">{message}</Notice>}
      {error && <Notice tone="warn">{error}</Notice>}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="上传带宽" htmlFor="speed-upload">
          <Select
            id="speed-upload"
            value={uploadId}
            onChange={(event) => setUploadId(event.target.value)}
          >
            <option value="">未申报</option>
            {initial.options.upload.map((tier) => (
              <option key={tier.id} value={String(tier.id)}>
                {tier.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="下载带宽" htmlFor="speed-download">
          <Select
            id="speed-download"
            value={downloadId}
            onChange={(event) => setDownloadId(event.target.value)}
          >
            <option value="">未申报</option>
            {initial.options.download.map((tier) => (
              <option key={tier.id} value={String(tier.id)}>
                {tier.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Button type="button" variant="primary" disabled={pending} onClick={() => void save()}>
            {pending ? "保存中…" : "保存档位"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
