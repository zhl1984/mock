# Vite 安全升级实施方案

**目标：** 修复 Vite 6.2.2 的已知风险，同时保留三个环境构建、旧浏览器兼容和两个 SDK 的发布行为。

**方案：** 分离应急修复与大版本迁移。先验证 6.x 修复版本，再评估 Vite 8 的构建引擎迁移；任何版本均以执行时安全审计及回归结果为准，不将“最新”视为无漏洞保证。

**技术栈：** Vue 3、Vite、Yarn 4.16.0、Vitest、官方 Vue/legacy 插件、Terser。

## 已核实的现状（2026-11-20）

- 主依赖 Vite 6.2.2；plugin-vue 5.2.3 支持 Vite 5/6，plugin-legacy 6.0.0 支持 Vite 6。
- 锁文件另有 Vitest 4.1.10 解析的 Vite 8.2.2，升级顶层依赖不会自动证明所有 Vite 副本均安全。
- npm 查询：Vite latest 为 8.3.8，previous 为 6.4.6；不使用 beta 8.4.0-beta.1。
- Vite 6.4.6 的 Node 要求为 ^18.0.0 || ^20.0.0 || >=22.0.0；Vite 8.3.8 要求 ^20.19.0 || >=22.12.0。
- 当前本地 Node 为 24.9.0，Docker 使用内部 Node 22 基础镜像，具体小版本尚未核实。
- 官方最新 plugin-vue 6.0.11 支持 Vite 5/6/7/8，plugin-legacy 8.2.4 要求 Vite ^8.0.0；二者要求 Node ^20.19.0 || >=22.12.0。
- Vite 配置开启 server.host=true；开发服务可能被局域网访问。实际风险取决于具体公告、网络暴露和启动选项，不能仅凭版本推断生产站点已被利用。

## 第一阶段：优先低改动修复

- [ ] 获取用户扫描报告的漏洞编号或公告链接；同时执行 `yarn npm audit --all --recursive --json`，保存直接与传递依赖的告警及修复范围。检查 Vite 官方安全公告，不仅依赖审计是否报错。
- [ ] 建立独立升级分支，记录当前基线提交和现有测试/构建失败；不夹带业务修改。
- [ ] 将 Vite 精确锁定为 6.4.6：`yarn add -D --exact vite@6.4.6`。官方插件先保留现有版本，减少变更范围。
- [ ] 检查 Yarn peer dependency 提示及 yarn.lock 中全部 Vite 解析，单独处理 Vitest 的 8.2.2 副本；若 6.4.6 不覆盖报告漏洞或已不受安全维护，跳过本阶段发布，执行第二阶段。
- [ ] 执行下文完整验证；通过后提交 package.json、yarn.lock 和验证记录。此阶段不是长期停留在旧主版本的理由。

## 第二阶段：迁移当前稳定主版本

- [ ] 构建机、本地及内部 Docker 基础镜像确认 Node >=22.12.0；选择仍受维护的 Node 22/24 修复版本并固定镜像版本或摘要，记录其实际 node --version。
- [ ] 精确升级 Vite 8.3.8、plugin-vue 6.0.11、plugin-legacy 8.2.4。执行时再次查询版本与公告，目标发生变化时更新此方案。
- [ ] 对照 Vite 7、8 迁移说明逐项审核；Vite 8 切换 Rolldown 构建引擎，重点核实插件钩子、动态导入、chunk 行为和输出差异，不默认认为替换版本即可。
- [ ] 验证 unplugin-vue-components 28.4.1 的 Vite 8 兼容性；仅在实际不兼容时升级到明确支持的精确版本，不整体更新无关依赖。
- [ ] 检查 vite.config.ts 的 legacy targets、Terser 配置、dev/test/prod mode、代理及自动组件导入。Vitest 的 test 配置若出现类型错误，用 vitest/config 的 defineConfig 或独立测试配置解决，不关闭检查。
- [ ] 检查 vite.sdk.config.ts 的精确 HTTP 别名、IIFE/ES 双格式、全局名、文件名、publicDir=false 与 emptyOutDir=false。仅按迁移文档调整必要配置。
- [ ] 重新审计完整依赖树，验证 Vite 旧副本已消除或均处于公告修复范围。

## 验证与放行条件

- [ ] `yarn install --immutable`；检查 `yarn explain peer-requirements`，确认相关依赖契约满足。
- [ ] 对变更配置执行 Prettier、ESLint；执行 `yarn type-check` 和 `yarn test`，区分既有失败和新增失败，不为版本配置编写源码字符串测试。
- [ ] 顺序执行 `yarn build:dev`、`yarn build:test`、`yarn build:prod`，分别记录结果；产物会覆盖，分别核验后再执行下一环境。
- [ ] 每次构建均必须运行 build:sdk，确认 dist/sdk 中 scenario-client.js、scenario-client.es.js、tracking.js、tracking.es.js 均存在，且全局名和导出兼容。
- [ ] 确认主应用与 SDK 不新增 sourcemap；现代和 legacy 产物正常，约定浏览器下验证实际运行，不因 Vite 默认目标变化而静默抬高兼容门槛。
- [ ] 本地与 Docker 启动验证 HMR、/api 代理、Cookie 登录、路由懒加载、Ant Design 自动导入、静态资源和三个环境的专家云地址。
- [ ] 使用 Demo 验证 IIFE/ES SDK 加载、iframe READY、消息收发、收集、登录失效处理。检查构建产物体积与分包差异，显著变化需说明原因。
- [ ] 汇总具体漏洞修复证据、执行命令、退出码及剩余风险；全部满足后方可认定升级可发布。

## 文件范围与回退

必要文件：package.json、yarn.lock；按兼容问题最小修改 vite.config.ts、vite.sdk.config.ts、Dockerfile；同步 README.md 与 docs/requirements/build-environments.md。

升级单独提交。验证失败时回退该升级提交，恢复配套 package.json 和 yarn.lock 后执行 yarn install --immutable；禁止仅回退 package.json。已部署产物通过上一已验证镜像回滚，不在服务器临时安装依赖。

## 信息来源与待确认项

- npm 元数据：`npm view vite dist-tags --json`；`npm view vite@6.4.6 engines --json`；`npm view vite@8.3.8 engines --json`；官方插件的 version/peerDependencies/engines 查询。
- 安全公告：https://github.com/vitejs/vite/security/advisories
- 迁移说明：https://vite.dev/guide/migration
- 未收到用户扫描报告的具体编号；本次以完整依赖审计中的实际公告为修复依据，执行结果如下。

## 第一阶段执行记录（2026-11-20）

- 已将 Vite 精确升级至 `6.4.6`，保持官方插件、构建配置、三个环境和双 SDK 脚本不变。Rollup 随依赖解析从 `4.63.1` 更新为 `4.68.7`。保留工作区中 uuid 精确版本 `14.0.2` 的修改，并同步其锁文件描述符，没有更换 uuid 实际版本。
- `yarn npm audit --all --recursive --json`：Vite 公告数由 17 条降为 0；包含 `GHSA-x574-m823-4x7w`、`GHSA-356w-63v5-8wf4`、`GHSA-859w-5945-r5v3` 等文件访问限制绕过公告。审计覆盖 Vitest 引入的 Vite `8.2.2` 副本，本次未发现匹配的 Vite 告警。
- 审计命令退出码仍为 1，因为 Axios、Vue、vue-i18n、Vitest 等其他依赖仍有告警；这些告警未在本次修复。原始报告保存在本地忽略目录 `.temp/vite-audit-before.json`、`.temp/vite-audit-after.json`，不作为发布产物。
- `yarn install --immutable` 通过；`yarn explain peer-requirements` 中 Vite 与现有插件的契约满足。
- 对 package.json、README 及相关文档执行 Prettier 检查通过；对 `vite.config.ts`、`vite.sdk.config.ts` 执行 ESLint 且零告警通过。
- `yarn test`：160 个文件中 146 通过、14 失败；1239 项中 1205 通过、34 失败。保留 Vitest 和当前传递依赖，用缓存中旧 Vite `6.2.2` 的配置 API 运行相同全量测试，结果同样为 1205 通过、34 失败，失败项逐项一致。这是旧配置 API 的对照，并非完整旧锁文件安装基线，不据此宣称全量测试通过。
- dev/test/prod 完整构建均通过，每次均包含 `vue-tsc --noEmit` 和双 SDK 构建；逐环境检查四个 SDK 文件存在且 dist 不含 sourcemap。开发服务器启动成功，首页 HTTP 200 且包含 Vite 客户端入口；已停止验证进程。
- 构建存在 legacy 覆盖 build.target、混合静态/动态导入和大 chunk 警告；本次未修改分包及兼容目标。未进行真实浏览器、Cookie 登录、HMR、代理、Docker 和场景联调验收，不能将构建通过等同于完整发布验收。
- 隔离 worktree 因 `.git/refs` 权限失败，按回退规则在当前分支原位修改；未提交或发布。第二阶段 Vite 8 迁移未执行。
