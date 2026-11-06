# 前端技术文档

独立的 VitePress + Vue 3 + TypeScript + Ant Design Vue 工程，不属于根项目的 Yarn workspace。

站点维护 SDK 与常用全局能力的使用指引、API 文档和可运行示例，目录保留为 `demo/`。当前提供 Tracking SDK 和 Scenario SDK，其他内容按后续需求逐步补充。

文档分为公共组件、常用Utils、通用Class、全局规范、SDK接入五个模块。`docs/guide/` 为统一概览，Tracking 位于 SDK接入分类下，保留 `docs/tracking/` 地址。

## 本地开发

使用 Node.js 22 或更高版本及 Yarn 4.16.0，在仓库根目录执行：

```powershell
cd demo
yarn install
yarn dev
```

开发地址：http://localhost:5080/。

### 本地真实面板联调

平台项目仍在仓库根目录运行 `yarn dev`（默认 `http://localhost:3000`），demo 在另一个终端按上面的方式运行 `yarn dev`，两个服务保持独立。

打开 **http://localhost:5080/scenario/platform/validation**，面板 URL 填写 `/scenario-iframe/embodied/1172/13572?layoutId=...`，或 `http://localhost:5080/scenario-iframe/...`；请替换为实际任务、样本与布局参数。demo 会将这些面板页面代理到本地平台的 3000 服务，浏览器中的 iframe 与 demo 同源。

需要登录时，在 **http://localhost:5080/login** 完成真实平台登录，再回到验证页加载面板。`/api/` 请求继续通过平台原有后端代理处理；不会绕过鉴权。不要直接输入跨源的 `http://localhost:3000/...` 面板 URL。

代理只存在于 demo 开发服务器。平台页面的模块入口及热更新仍由 3000 提供，demo 自己的资源和热更新继续使用 5080；无需修改平台配置、启动命令或文档 base。请使用 localhost 访问两个服务。修改 demo 配置后需重启 demo；静态部署不包含该本地代理。

## 验证与发布

```powershell
yarn type-check
yarn build
yarn preview
```

构建结果位于 `docs/.vitepress/dist/`，可独立部署。默认部署在站点根路径；部署到子路径时需要在 `docs/.vitepress/config.ts` 配置对应 `base`。

## 维护约定

- `docs/` 是发布内容；本文件与 requirements.md 仅用于工程维护。
- `docs/.vitepress/config.ts` 维护站点导航及配置，`theme/index.ts` 注册 Ant Design Vue。
- Tracking 位于 `docs/tracking/`，Scenario 位于 `docs/scenario/`，按引言、导出文档、完整 Demo 组织，原 HTML 与通讯 Markdown 保留。
- `yarn dev` 和 `yarn build` 自动构建两个 SDK 的真实 ES/IIFE 产物及演示平台通信模块到 `docs/public/sdk/`，不覆盖根项目 dist；SDK 源码变化后重启或执行 `yarn prepare:sdk`。
- Scenario 面板入口为 `docs/scenario/panel.md`，仅由同源演示 iframe 使用。保存、提交和质检只执行收集，审核只展示参数，不发送真实业务请求。
- 构建依赖根项目已安装的 Vite 和 SDK 工具链，首次使用先在仓库根目录执行 `yarn install`，再进入 demo 安装自身依赖。
- Demo SDK 构建单独将 API 地址设为 `https://tracking-demo.invalid`，心跳在 Network 可见但预期失败，避免写入真实数据。仅手动加载真实平台面板时，其业务接口经本地平台代理转发；这些请求保持真实行为。根项目正式构建与 SDK 源码不受影响。变更后重新运行 `yarn dev` 或 `yarn prepare:sdk`。
- 安装依赖应在本目录执行，独立提交本目录的 yarn.lock，不修改根项目锁文件。
- 不提交 node_modules、缓存及构建产物。
