# 多环境构建

## 功能目标与使用场景

支持开发、测试和生产部署时选择外部服务地址，保留本地开发工作台配置。

## 配置与展示内容

公共配置位于 `.env`；本地启动沿用 `.env.development`。
部署构建使用 `.env.dev`、`.env.test`、`.env.prod`，避免加载本地 localhost 工作台地址。
专家云通过 `VITE_EXPERT_CLOUD_URL` 配置：dev 使用 `http://zjy.dev.whdei.com:8190`，test/prod 暂使用 `http://zjy.test.whdei.com:8191`。
生产地址确定后仅需更新 `.env.prod`。

## 交互规则与状态处理

- `yarn dev`：本地启动，专家云使用开发地址。
- `yarn build:dev`、`yarn build:test`、`yarn build:prod`：分别构建对应环境。
- `yarn build` 默认等同 `yarn build:prod`。
- 各构建均先执行类型检查，再构建平台和两个 SDK；产物仍位于 `dist`，连续构建会覆盖上一环境产物。
- 专家云 HTTP/HTTPS 地址在新页签打开；其他地址在当前页替换，未配置地址的能力保留原提示。

## 接口依赖

不新增 API；沿用已有请求基础路径、鉴权与工作台公共配置。
环境变量在构建时写入产物，部署后修改环境文件需要重新构建。

## 验收标准

- 三个模式均可解析正确的专家云地址，dev 构建不加载 `.env.development` 的 localhost 配置。
- 默认构建及 prod 暂跳转测试专家云。
- 各构建保留类型检查与 SDK 构建流程。
