FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/ .yarn/
RUN corepack enable && yarn install --immutable

COPY . .
RUN yarn build

FROM nginx:1.22-alpine

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
