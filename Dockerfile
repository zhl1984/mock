# syntax=docker/dockerfile:1
FROM git.whdei.com:5050/autolabeling/xtreme1/node:24-bookworm AS build

WORKDIR /app
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com \
    YARN_ENABLE_GLOBAL_CACHE=true \
    YARN_NPM_REGISTRY_SERVER=https://registry.npmmirror.com
COPY package.json yarn.lock .yarnrc.yml ./
# BuildKit 缓存挂载：yarn 全局缓存跨次构建持久化，依赖只在首次构建下载，
# 之后 rebuild 直接复用（每次可省 5~10 分钟）。需 DOCKER_BUILDKIT=1 / buildx（92 构建机已满足）。
RUN --mount=type=cache,target=/root/.yarn/berry/cache \
    corepack enable \
    && corepack prepare yarn@4.16.0 --activate \
    && yarn config set npmRegistryServer https://registry.npmmirror.com \
    && yarn install --immutable

COPY . .
# vite 构建(sourcemap+terser+legacy 双份产物)堆内存约 2GB，会撞 Node 默认堆上限
# 导致 OOM(exit 129)，显式放开到 4GB（2026-11-09，11-06 起 UI 流水线连续两连败）
RUN NODE_OPTIONS=--max-old-space-size=4096 yarn build

FROM git.whdei.com:5050/autolabeling/fe-management/base-nginx:1.22

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
