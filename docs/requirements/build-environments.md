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
- 开发服务直接加载 `@autolabeling/fe-libs/watermark` 的 ESM 产物，避免首次加载主布局时因依赖重新预构建而中断页面导航。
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
- 开发服务冷启动后直接进入已授权的任务管理路由，主布局与水印正常加载。

## 构建依赖安全基线

Vite 从 `6.2.2` 精确升级到 `6.4.6`，保留 `@vitejs/plugin-vue 5.2.3` 与 `@vitejs/plugin-legacy 6.0.0`。本次不调整环境变量、浏览器兼容目标及 SDK 的 IIFE/ES 输出约定。

升级后需执行不可变安装、完整依赖审计、类型检查、测试及三个环境构建；每个环境都必须保留两个 SDK，且不生成 sourcemap。审计无 Vite 条目仅代表当前公告库没有匹配项，不代表其他依赖无漏洞。验证结果和未完成的人工验收记录在 [升级方案](../../superpowers/plans/2026-11-20-vite-security-upgrade.md)。

## Docker 与发布流水线

Docker 构建必须显式传入 `BUILD_ENV=dev|test|prod`，例如：

```sh
docker build --secret id=NPM_AUTH_TOKEN,env=NPM_AUTH_TOKEN --build-arg BUILD_ENV=test -t management:test .
```

Dockerfile 执行对应的 `yarn build:<环境>`；未传或值非法时直接失败，不使用默认的生产构建。CI 的公共构建模板校验模式后，将其传给 Docker；保留现有 `BUILD_FLAGS` 扩展参数。

安装私有依赖时，GitLab CI 默认将 `CI_JOB_TOKEN` 用作 `NPM_AUTH_TOKEN`。`fe-libs` 项目需在 CI/CD Job Token 的授权清单中允许 `fe-management`。已配置的 `NPM_AUTH_TOKEN` 可继续覆盖默认值。测试任务直接使用该环境变量，镜像构建通过 BuildKit secret 传入，Docker 只在安装依赖的步骤读取该 secret。

| 构建入口                                      | BUILD_ENV                 | 发布目标            |
| --------------------------------------------- | ------------------------- | ------------------- |
| dev 分支                                      | dev                       | 34 开发环境         |
| test 分支                                     | test                      | 35 测试环境         |
| 个人预览分支                                  | dev                       | 34 个人预览         |
| UI、ui/preview                                | test                      | 35 UI 预览          |
| 候选发布                                      | DEPLOY_ENV 的 dev 或 test | 用户选择的 34 或 35 |
| main 兼容构建、RELEASE_TAG 构建、正式版本 tag | prod                      | 生产模式产物        |

候选镜像使用 `cand-<环境>-<分支>-<SHA>`，构建与部署引用同一个变量，避免同一提交分别发往开发和测试时覆盖彼此的环境配置。

专家云地址仍在构建时写入产物。当前 `.env.prod` 暂用测试专家云的安排保持原有需求；切换正式入口前需核实入口可用，并重新构建发布。

部署验收须实际点击“进入专家云”，确认目标地址符合所选环境，同时检查其他工作台入口。流水线成功不代表跳转验收完成。

后续将本分支合并到 release、dev、test 或 master 时，必须配套保留 Dockerfile 与 CI 的修改；现有 CI 一致性保护会拒绝不同的 `.gitlab-ci.yml`，不能让自动同步把环境参数修复覆盖掉。
