FROM git.whdei.com:5050/autolabeling/fe-management/base-node:22-bookworm-slim AS build

WORKDIR /app
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com
COPY package.json yarn.lock .yarnrc.yml ./
# COPY .yarn/ .yarn/
RUN --mount=type=secret,id=NPM_AUTH_TOKEN,required=true \
    export NPM_AUTH_TOKEN="$(cat /run/secrets/NPM_AUTH_TOKEN)" \
    && corepack enable \
    && corepack prepare yarn@4.16.0 --activate \
    && yarn config set npmRegistryServer https://registry.npmmirror.com \
    && yarn install --immutable

COPY . .
# 提升 Node 构建堆上限，避免大代码量构建时撞上默认约 2GB 的 old-space 限制
ENV NODE_OPTIONS=--max-old-space-size=4096
# 由发布目标显式选择构建配置，缺失或非法时禁止回退到生产模式。
ARG BUILD_ENV
RUN case "$BUILD_ENV" in \
      dev|test|prod) yarn "build:$BUILD_ENV" ;; \
      *) echo "BUILD_ENV must be dev, test or prod" >&2; exit 1 ;; \
    esac

FROM git.whdei.com:5050/autolabeling/fe-management/base-nginx:1.22

# 接口转发目标的默认值：旧单体后端，并去掉 /api 前缀，与改造前的行为一致。
# 三服务微服务的环境在编排里覆盖为 API_UPSTREAM=<网关地址>、API_PATH_MODE=keep，
# 两个变量的含义见 deploy/nginx/default.conf.template。
ENV API_UPSTREAM=backend:8080 \
    API_PATH_MODE=strip
# 运行时由基础镜像自带的入口脚本按环境变量把模板渲染成 /etc/nginx/conf.d/default.conf。
COPY deploy/nginx/default.conf.template /etc/nginx/templates/default.conf.template
# 再按默认值预渲染一份放进镜像：部署方式如果绕过了入口脚本，容器也按默认行为工作。
RUN envsubst '$API_UPSTREAM $API_PATH_MODE' \
    < /etc/nginx/templates/default.conf.template \
    > /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
