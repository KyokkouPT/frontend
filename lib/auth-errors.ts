import { ApiClientError } from "@/lib/api/client";

/**
 * 把认证接口的错误翻译成用户能看懂的中文。
 *
 * 后端的 zod schema 用的是英文默认消息（`Too small: expected string to have >=1 characters`），
 * 这类文案直接展示给用户毫无意义。能按 code 映射的走本地文案，其余给通用提示。
 * 真正的修复应该在 backend 的 zod schema 里写中文 message，这里只是前端兜底。
 */
const BY_CODE: Record<string, string> = {
  invalid_credentials: "用户名或密码不正确",
  captcha_invalid: "图形验证码错误或已过期，已刷新",
  captcha_expired: "图形验证码已过期，已刷新",
  totp_invalid: "两步验证码不正确",
  totp_required: "该账号启用了两步验证，请输入动态验证码",
  account_suspended: "账号已被停用，请联系站务",
  account_banned: "账号已被封禁，可在申诉页提交申诉",
  rate_limited: "尝试过于频繁，请稍后再试",
  validation_failed: "填写内容有误，请检查后重试",
};

export function friendlyAuthError(error: unknown): string {
  if (error instanceof ApiClientError) {
    const mapped = BY_CODE[error.code];
    if (mapped) return mapped;
    // 后端返回的中文业务消息可以直接用；英文（zod 默认）一律换掉
    if (error.message && /[\u4e00-\u9fa5]/.test(error.message)) return error.message;
    return "操作失败，请稍后重试";
  }
  return "登录失败，请稍后重试";
}
