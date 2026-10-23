# 构建流程与检查记录

## 功能目标与使用场景

- 为本地生产打包、Docker 镜像构建和 GitLab MR 提供统一构建入口。
- 本轮经用户确认仅整理构建与验证打包，存量业务类型问题单独记录，不扩展修改业务页面。

## 命令与产物

- 运行环境为 Node.js 24+、Corepack、根项目 Yarn 4.16.0；医疗子工程沿用锁定的 pnpm 11.5.2。
- `yarn build`：医疗资源准备 → `build:app` → `build:verify`，任何步骤失败立即停止。
- `yarn build:medical`：强制安装锁定依赖并重建医疗源码；保留旧 `medical:*` 命令。
- `yarn build:app`：仅运行 Vite 生产打包，不代表已准备或验证医疗资源。
- `yarn build:verify`：验证 `dist/index.html`、`dist/ct-designer/index.html`、医疗 `app-config.js` 非空，且 `dist/assets/` 包含 JS。
- `yarn check`：格式、ESLint、类型检查；`yarn type-check` 使用 `vue-tsc -b --noEmit` 检查项目引用。

## 执行与状态规则

- 构建复用原有医疗源码指纹缓存，首次构建依赖网络安装医疗依赖；强制医疗构建可验证真实编译链。
- 打包和质量检查分别返回真实退出码。按用户本轮选择，存量类型错误不纳入 `build`，但保留为独立质量门禁。
- GitLab MR 的 `mr-build` 与 `mr-validate` 同阶段独立执行；既有类型检查 Job 不删除、不忽略失败。
- CI 声明的 Node 镜像统一为 24；若 Runner 使用 Shell executor，则仍需运维将宿主 Node 更新至 24+，`image` 对 Shell executor 不生效。
- `.gitlab-ci.yml` 有目标分支一致性保护，本次流程变更需按团队规则同步目标分支的统一 CI 配置，不能绕过保护。
- 保留既有业务接口、鉴权、UI mock 构建模式和路由地址；不新增依赖。

## 部署依赖与验收标准

- Nginx 提供整个 `dist/`，主应用与 `/ct-designer/` 分别使用自己的 HTML 回退。
- 生产 `/api/` 由 Nginx 反向代理；本地 `VITE_PROXY_URL` 不作为生产配置使用。
- 在 Node 24 下 `yarn build:medical` 强制构建成功，`yarn build` 返回 0 且产物验证成功。
- 不以存在旧 `dist/` 或只通过类型检查代替实际生产打包。
- 本地打包验证不代表已执行远端 GitLab 流水线或 Docker 镜像发布。

## 存量类型问题（2026-10-23）

原命令 `vue-tsc --noEmit` 使用根 `tsconfig.json`，其 `files: []` 不会检查引用项目，
曾造成类型检查表面成功。本轮修正命令为项目引用检查，不关闭任何规则。

当前完整检查首先在以下模板断言处出现 TS1005/TS1128，阻止后续完整诊断：

- `src/views/model-config/components/ConnectModelModal.vue:428`
- `src/views/model-config/components/EditModelModal.vue:466`

排查时临时去除这两处模板断言后，发现的其他问题包括：

- 标签树选择事件参数与业务节点类型不匹配。
- `Object.hasOwn`、`String.replaceAll` 与当前 TypeScript lib 配置不匹配。
- 标注任务、质检评论、质检任务的模型转换存在字段或联合类型不匹配。
- 动态表单、标签模版、日期区间、Select/Switch 等组件绑定类型不匹配。
- 部分类型导出、未使用变量、路由元数据和单元测试夹具未与当前模型同步。

临时排查改动已撤回，业务源码保持原样。这些问题留待独立修复；
不能宣称 `yarn type-check` 或整条 CI 已通过。
