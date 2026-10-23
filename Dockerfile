# syntax=docker/dockerfile:1
FROM git.whdei.com:5050/autolabeling/fe-management/base-node:22-bookworm-slim AS build

WORKDIR /app
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com \
    YARN_ENABLE_GLOBAL_CACHE=true \
    YARN_NPM_REGISTRY_SERVER=https://registry.npmmirror.com
COPY package.json yarn.lock .yarnrc.yml ./
# COPY .yarn/ .yarn/
# BuildKit 缓存挂载：yarn 全局缓存跨次构建持久化，依赖只在首次构建下载（与 UI 分支 b74bb9b0 对齐）
RUN --mount=type=cache,target=/root/.yarn/berry/cache \
    corepack enable \
    && corepack prepare yarn@4.16.0 --activate \
    && yarn config set npmRegistryServer https://registry.npmmirror.com \
    && yarn install --immutable

COPY . .
RUN yarn build

FROM git.whdei.com:5050/autolabeling/fe-management/base-nginx:1.22

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
