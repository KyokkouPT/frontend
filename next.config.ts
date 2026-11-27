import type { NextConfig } from "next";

/**
 * 本地开发：浏览器只访问 Next（31002），
 * /api、Tracker、RSS、下载由 rewrites 转发到后端（31001）。
 * 生产由前端 Nginx 直接反代这些路径，不依赖 rewrites。
 *
 * 这里不发送 X-Kyou-Secret：本地直连模式不需要它。
 */
const apiOrigin = process.env.API_ORIGIN ?? "http://127.0.0.1:31001";

/**
 * 开发期工具页（/dev/*）的构建期开关。
 *
 * Next 的 `env` 会把值**静态内联**进构建产物，所以生产构建里就是 `"false"`，
 * 不会被运行时环境变量改回来。这正是 `/dev/loading` 这类页面需要的：
 * 生产必须 404，开发要能随时打开。
 */
const isDevServer = process.env.NODE_ENV === "development";
const devToolsEnabled = isDevServer ? "true" : "false";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  env: {
    NEXT_PUBLIC_KP_DEV_TOOLS: devToolsEnabled,
  },
  reactStrictMode: true,
  // 本地开发时同时允许 localhost / 127.0.0.1 / LAN IP 访问 HMR 与字体资源。
  allowedDevOrigins: ["127.0.0.1", "localhost", "10.3.37.160"],
  // vendor/contracts 以 file: 符号链接引入，Turbopack 需要显式转译其中的 TS。
  transpilePackages: ["@kyokkou/contracts"],
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiOrigin}/api/:path*` },
      // announce/scrape 由 app/announce|[scrape]/[[...passkey]]/route.ts 手动反代：
      // rewrites 会重新编码 info_hash/peer_id 的二进制 query，不能用于 Tracker。
      // /rss 与 /rss.xml 都是后端 RSS 端点；前端说明页在 /me/rss，二者不冲突。
      { source: "/rss", destination: `${apiOrigin}/rss` },
      { source: "/rss.xml", destination: `${apiOrigin}/rss.xml` },
      // 只代理下载端点；/t/[id] 是页面路由，不能被 rewrite 掉。
      { source: "/t/:id/download", destination: `${apiOrigin}/t/:id/download` },
    ];
  },
};

export default nextConfig;
