# 场景配置重写实施计划

**Goal:** 用真实业务场景接口重写列表和新增页，替换全局 Store，清理过期项目场景依赖。

**Architecture:** API 负责协议转换与业务码校验；Pinia 使用 shallowRef 保存全量缓存；页面负责前端搜索分页和表单交互。新版项目成员树工具继续保留。

**Tech Stack:** Vue 3、TypeScript、Pinia、Ant Design Vue、Vitest、Yarn。

## 全局约束

- 用户已批准设计，继续在当前工作区实现，不创建 Git 提交。
- 不新增依赖，不改登录、通用请求封装及新版项目表单业务。
- 一次请求 pageNo=1、pageSize=1000；四个无接口统计列显示 `-`。
- 执行方式：当前会话按任务顺序实施；审查时使用独立 reviewer。

## Task 1：需求与 API / Store

- [x] 更新两份场景需求和项目需求中的过期依赖说明。
- [x] 新增 `src/api/scenario.test.ts`，先验证新路径与 DTO 转换、业务错误优先级、空值和非法结构。
- [x] 新增 `src/stores/scenario.test.ts`，验证固定全量查询、初始化并发合并、失败重试、刷新复用进行中的请求、不追加查询。
- [x] 运行 `yarn.cmd test src/api/scenario.test.ts src/stores/scenario.test.ts`，确认旧实现不能满足新契约。
- [x] 重写 `src/api/scenario.ts`：Scenario 为 `{id,name,description,createdAt}`，ScenarioInput 为 `{name,description}`；保留列表、新增、删除方法名，移除无调用方的旧 API。
- [x] 重写 `src/stores/scenario.ts`，显式 initialize、refresh，保留失败状态供所有调用方重试。
- [x] 重跑上述测试，修正实现直至通过。

## Task 2：页面与旧依赖清理

- [x] 重写列表 `src/views/scenario-config/index.vue`，接全局缓存、前端搜索、表格分页、禁用查看、确认删除与错误重试。
- [x] 新建 `src/views/scenario-config/create/index.vue`，独立双字段表单，固定底部操作；以交互测试防止空白名称、重复提交和创建成功后缓存刷新失败导致重复创建。
- [x] 更新路由指向新入口，移除旧编辑、复制与查看路由；移除旧场景表单和标签规则选择器。
- [x] 删除旧 ProjectSceneStep、ProjectMemberStep，将 members-state 缩减为新版仍调用的成员树工具；删除旧成员联动测试，保留成员树转换回归测试。
- [x] 混合项目分区测试仅清理场景相关用例和 mock，保留基础信息、数据来源用例。
- [x] 更新中文语言包，移除本模块失效文案，保留新版项目用到的文案。

## Task 3：验证与审查

- [x] 运行改动文件 Prettier 和 ESLint、项目类型检查、相关测试及生产构建。
- [x] 搜索旧场景 API、模型和已删除组件引用，确认没有悬空调用。
- [x] 独立 reviewer 按已批准设计检查未提交变更；修复有证据的问题并重跑相关检查。
- [x] 报告实际检查结果和未完成的人工/后端联调验证；保持全部实现未提交。

## 验证记录

- 场景 API、Store、创建交互、成员树及项目分区：35 项通过。
- 场景前端搜索、项目列表与工具、路由开发状态：10 项通过。
- 改动文件 ESLint、Prettier、vue-tsc、git diff --check 通过。
- yarn build 完整通过（主应用及两个 SDK）；保留现有构建体积和混合导入警告。
- 刷新策略已按用户最终确认简化：进行中的查询直接复用，不排队追加查询；测试同步覆盖这一约定。
- 开发服务 http://localhost:3001/ 已启动；未进行真实后端联调及浏览器视觉验收。
- 用户要求不提交，所有本轮实现保持未提交。

## 错误展示修订

依照用户确认，移除页面顶部错误横幅。全局 Axios 已处理的异常不重复 message，业务错误及未跳转的 404 使用 message。重试复用表格刷新按钮，保留失败状态及旧缓存。
