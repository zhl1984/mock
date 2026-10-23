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
# medical 子工程 pnpm 依赖：store 挂 BuildKit 缓存跨次构建持久化，配合 medical-designer/.npmrc
# 的 npmmirror 源，把每次 ~7 分钟的官方源全量下载降为首次下载、后续秒级命中。
RUN --mount=type=cache,target=/pnpm/store \n    npm_config_store_dir=/pnpm/store yarn build

FROM git.whdei.com:5050/autolabeling/fe-management/base-nginx:1.22

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
