/**
 * 开发期专属页面的开关。
 *
 * 为什么不直接用 `process.env.NODE_ENV`：
 * 实测 `next build` 之后用 `NODE_ENV=production` 启动，`/dev/loading` 仍返回 200，
 * 说明服务端组件里的运行时 NODE_ENV 判断并不可靠 —— 这类页面一旦漏网，
 * 生产环境就多了一个不该存在的路由。
 *
 * 所以改为**构建期常量 + 运行时第二道闸**：
 *
 * 1. `next.config.ts` 的 `env` 会把 `NEXT_PUBLIC_KP_DEV_TOOLS` 静态内联进产物。
 *    它只在 `next dev` 时为 `"true"`，`next build` 时为 `"false"`。
 *    内联意味着构建完成后无法用环境变量改回来。
 * 2. 页面里再做一次 `NODE_ENV !== "production"` 判断作为兜底。
 *
 * 注意：常量必须在模块顶层求值 —— 写进函数里会被 Next 的常量折叠优化掉，
 * 出现过「判断被整个删掉、notFound() 无条件执行」的情况。
 */

/** 构建期写入：`next dev` 为 "true"，`next build` 为 "false"。 */
const BUILD_FLAG = process.env.NEXT_PUBLIC_KP_DEV_TOOLS;

/** 是否允许访问 `/dev/*` 页面。 */
export const DEV_TOOLS_ENABLED: boolean =
  BUILD_FLAG === "true" && process.env.NODE_ENV !== "production";
