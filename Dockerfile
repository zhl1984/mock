FROM git.whdei.com:5050/autolabeling/fe-management/base-node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/ .yarn/
RUN corepack enable && yarn install --immutable

COPY . .
RUN yarn build

FROM git.whdei.com:5050/autolabeling/fe-management/base-nginx:1.22

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
