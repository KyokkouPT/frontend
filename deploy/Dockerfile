# KyokkouPT 前端镜像。
#
# Next.js 以 `next start` 常驻运行；静态资源由 Next 自己出，
# 不需要把它导成静态站点（项目明确不做静态导出）。
#
# 构建：
#   docker build -f deploy/Dockerfile -t kyokkoupt-frontend:latest .
FROM node:24-bookworm-slim AS deps
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
COPY vendor ./vendor
RUN pnpm install --frozen-lockfile

FROM node:24-bookworm-slim AS build
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Next 的 build 会把 API_ORIGIN 写进 rewrites，所以构建期就要给对。
# 生产里 /api、/announce 等由前端 Nginx 先接走，这里的值只影响 rewrites 的回退与
# 服务端 RSC fetch 的默认值；仍然给它一个正确的公开地址。
ARG API_ORIGIN=https://pt.example.com
ENV API_ORIGIN=$API_ORIGIN
RUN pnpm build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=31002
ENV HOSTNAME=0.0.0.0

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --from=build /app/vendor ./vendor
# 没有 public/ 目录时 COPY 会失败，所以用通配 + 允许为空。
COPY --from=build /app/public* ./

USER node
EXPOSE 31002

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||31002)+'/login').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "31002"]
