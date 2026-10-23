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
    && corepack prepare pnpm@11.5.2 --activate \
    && yarn config set npmRegistryServer https://registry.npmmirror.com \
    && yarn install --immutable

COPY . .
# medical 子工程 pnpm 依赖：store 挂 BuildKit 缓存跨次构建持久化，配合 medical-designer/.npmrc，二次构建起 pnpm install 降到秒级（35 出口每请求 10s+，install 慢的大头是 metadata 请求而非下载）。
# 的 npmmirror 源；prefer-offline 跳过 metadata 在线校验——35 构建机出口到任何 registry
RUN --mount=type=cache,target=/pnpm/store npm_config_store_dir=/pnpm/store npm_config_prefer_offline=true yarn build

FROM git.whdei.com:5050/autolabeling/fe-management/base-nginx:1.22

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
