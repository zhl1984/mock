# 跨场景接入测试工作台实施计划

## 当前初始化迁移

具身智能三个持有数据的面板分别 queryAnnotations 自有分区，属性沿用中继。移除 SCENARIO_DATA_INIT 接收和测试场景主动查询初始化；对象、片段初始化后发布完整 PLATFORM_STATE_CHANGE，GLOBAL 仅收集返回。迁移组件测试到真实 API 边界，覆盖历史回显、片段转换、模式权限、切样本和 GLOBAL 不回传状态。同步 Demo 配置教程、面板消息目录和联调示例。历史任务中的场景主动初始化不再执行。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. 在当前会话顺序执行，不主动分派子代理。

**Goal:** 提供配置驱动的具身智能测试工作台，完整演示正式 SDK 与平台面板的业务接入。

**Architecture:** 宿主以 header、viewer、panels 固定区域组合页面，CommonIframe 通过 SDK 创建真实面板。无 Vue 依赖的场景接入模块维护模拟运行时和协议适配，通用操作只收集校验；必要参与者规则与布局分离。

**Tech Stack:** Vue 3、TypeScript、Ant Design Vue、现有 ScenarioMessageClient、tracking、Vitest、Yarn；不新增依赖。

## 全局约束

- 用户负责 Git 提交，所有任务均不执行 git add/commit。
- 实现前读取 AGENTS.md、README.md、页面需求、ui-guidelines、表格规范及 form-modal-guidelines；按修改范围应用 Vue 与测试技能。
- 以 src/views/scenario-iframe/test/requirements.md 及对应设计文档为验收依据。
- 不直接 import 业务 layouts 组件，不绕过登录，不改变已有场景路由及默认业务行为。
- 通用四个操作不真实保存、质检写入或推进进度；平台面板与个性化组件不受全局限制。
- 国际化管理文案，复用工具类和主题变量，函数具有用途注释，不使用 any 或关闭规则。
- 业务行为先写失败测试；静态模板和布局不新增源码字符串测试。

## 任务一：核对现有协议并定义配置契约

**文件：** 新建 test/types.ts、test/config.ts、test/config.test.ts；读取 messages/scenario.d.ts、messages/scenario.js、layouts/embodied/index.ts 及各面板需求与监听处理。

**接口：** WorkbenchConfig 包含 header、viewer、panels；PanelConfig 包含 id、layoutId、platformType、width、query、createBy；必要参与者使用独立 Record<CollectionPurpose, string[]>。CollectionPurpose 沿用 SDK 已支持用途，不自行新增消息。

- [ ] 核实精确实例发送与回执身份能力，记录两个 label 面板的定向初始化方式；若公共 SDK 无法满足，先说明影响并确认，不擅自扩展公共 API。
- [ ] 定义 createBy 判别联合：`'init' | { type: 'button'; labelKey: string }`，header/viewer 为可替换组件，业务 iframe 配置不含 component。
- [ ] 测试重复 id、非法宽度、保留 query 字段和未知场景；错误必须在创建 iframe 前被识别。
- [ ] 实现配置解析，运行 `yarn.cmd test src/views/scenario-iframe/test/config.test.ts`。

## 任务二：SDK 面板会话与实例生命周期

**文件：** 新建 test/session.ts、test/session.test.ts、test/components/CommonIframe.vue；如纯 JS 接入模块最终位于独立目录，保留会话与 Vue 组件分离。

**接口：** createWorkbenchSession({ client, context, panels }) 返回 openPanel(id, container)、closePanel(id)、destroy()；实例状态区分 closed、creating、waiting、ready、failed。client 使用现有 SDK 声明类型，禁止伪造简化协议。

- [ ] 失败测试验证同 id 重复打开只 createIframe 一次、关闭调用 removeIframe、重开创建新实例、destroy 清理全部实例。
- [ ] 构建正式面板 URL，公共上下文覆盖保留字段；使用 SDK createIframe，load 只进入 waiting，业务 READY 才进入 ready。
- [ ] 实现任务/样本代际标识，切换和销毁后忽略旧异步结果；测试旧 READY 不初始化新样本。
- [ ] CommonIframe 仅维护容器与生命周期事件，在卸载时释放实例；不导入业务面板。
- [ ] 运行 `yarn.cmd test src/views/scenario-iframe/test/session.test.ts`。

## 任务三：具身智能运行时与可复用接入 JS

**文件：** test/embodied/config.ts、scenario.js、scenario.d.ts、requirements.md。移除 runtime.ts 和 tracking.ts；计时只在 scenario.js 直接调用既有 SDK，开关策略留在 Viewer。保持 SDK 入口和构建配置不变。

**接口：** createEmbodiedWorkbenchAdapter({ client, context }) 返回 initializePanel、applyViewerAction、setCurrentTime、destroy；操作签名和载荷引用已核对的面板契约，保持 JS 与 d.ts 一致。

- [ ] 先为对象新增/更新/删除/选择、片段切换、当前时间推送及两个 label 面板初始化隔离写失败测试。
- [ ] 按正式 FRAME、SEGMENT、GLOBAL 契约发送调用者提供的数据；通信 utils 不维护状态或校验 payload，不按 platformType 广播异构初始化数据。
- [ ] 实现平台消息到模拟运行时、再回传状态的闭环；不将接口结果数据与运行时概要混用。
- [ ] 配置四个具身智能面板及各用途必要参与者，明确 action-property 的协作身份与收集责任，不机械要求所有可见面板都直接提供结果。
- [ ] 模拟模块仅供测试页使用，不加入 SDK 导出，保留既有 SDK 入口与发布范围。
- [ ] 运行测试页相关测试，再运行 `yarn.cmd build:sdk` 并检查产物 source map 不包含测试模块。

## 任务四：通用列表、头部收集与计时

**文件：** 新建 test/components/CommonViewer.vue、CommonHeader.vue、test/actions.ts、actions.test.ts、test/useWorkbenchTracking.ts、tracking.test.ts；按现有语言包组织新增对应 keys。

**接口：** CommonViewer 接收列表与当前选中项，发出 CRUD/选择事件并开放插槽；CommonHeader 接收宿主派生的动态按钮和 busy 状态。runWorkbenchAction 使用 SDK collectData；tracking 适配器只管理 startActivityTracking 的返回清理函数。

- [ ] 失败测试验证必需参与者缺席、空回执、无效回执、超时不能成功；暂存允许草稿、提交使用提交用途并尊重面板校验。
- [ ] 收集结果检查正式回执身份与分区；通用操作不得调用 saveAnnotations、submitAnnotations 或质检写入 API。测试使用 spies 防止后续误接写入方法。
- [ ] 通过/驳回只使用现有能力；无契约时提示不可用。结构化展示收集结果，使用“收集完成”“校验通过”，不假称业务已保存。
- [ ] Viewer 本轮只提供生命周期接线和最小状态回显；完整列表、片段及播放控件由用户在后续面板调试时逐步增加。场景具名流程入口放在 scenario.js。
- [ ] tracking 默认不启动；开启前验证真实统计参数。测试开关、重复开启、上下文切换及卸载只清理一次，页面隐藏继续交给现有 tracking。
- [ ] 核实 tracking 服务实际要求的 properties，不猜测业务字段；提示“启用后将产生真实接口调用”。
- [ ] 运行 `yarn.cmd test src/views/scenario-iframe/test/actions.test.ts src/views/scenario-iframe/test/tracking.test.ts`。

## 任务五：页面路由与区域编排

**文件：** 新建 test/index.vue、test/useWorkbench.ts；修改 src/router/index.ts 及对应语言包。读取现有 fullscreen 场景入口、路由鉴权与菜单策略。

**接口：** useWorkbench 统一维护 URL 上下文、会话、场景适配器、面板状态和动态按钮；页面负责组件装配，不重复消息逻辑。

- [ ] 添加 `/scenario-iframe-test/:scenarioType` 唯一路由，与现有场景宿主保持全屏入口和鉴权一致；不机械新增侧栏菜单或放开权限。
- [ ] 缺少 taskId/itemId 时显示参数入口，填写后更新 URL 并初始化；未知场景提示，不编造 ID 或回退场景。
- [ ] 编排头部、左侧 flex 查看器及右侧固定 px 宽面板；右侧内部横向滚动，面板内部纵向滚动，关闭面板释放空间。
- [ ] init 自动创建；按钮节点首次点击创建，重复点击定位已有实例；重建恢复配置顺序。
- [ ] 测试参数补齐后初始化、样本切换完整销毁、动态按钮创建与关闭重开等关键用户行为；不测试 CSS 字符串。
- [ ] 运行相关行为测试、`yarn.cmd type-check`；检查浅色、深色、长文案、短视口和四面板溢出。

## 任务六：开发者教程与完整验收

**文件：** 更新 demo/docs/scenario/quickstart.md、panels.md、collection.md、demo.md；新增 demo/docs/scenario/workbench.md，提供配置说明与主项目路由链接，按现有目录方式补导航。同步需求和设计中的实际落点。

- [ ] 说明 URL 参数、配置字段、运行时与面板边界、READY 和初始化顺序、必要参与者、计时真实请求，以及通用操作不会保存的行为。
- [ ] 提供主项目测试路由入口和场景适配器复用说明，不在 Demo 嵌入工作台或创建另一套 SDK 演示实例。
- [ ] 自定义 Header 示例说明可自行执行真实写入，不引入全局模拟开关或 API 拦截。
- [ ] 使用真实可用 taskId/itemId 浏览器联调四面板和左右闭环。没有可用任务时明确记录阻塞与未验收项，不使用硬编码数据冒充后端结果。
- [ ] 通过 Network 确认通用四个按钮无保存、质检写入和进度请求；默认无 tracking 请求，启用后有预期心跳，关闭有可能的结束上报。
- [ ] 执行 `yarn.cmd prettier --check` 检查所有变更文件；执行 `yarn.cmd lint`、`yarn.cmd type-check`、`yarn.cmd test`、`yarn.cmd build`，记录输出，避免无理由重复检查。
- [ ] 汇报变更、验证证据和未覆盖项，保留工作区由用户提交。

## 计划自检

配置、初始化、列表 CRUD、四面板协作、通用不写入、质检能力边界、tracking、上下文隔离和外部接入示例均有对应任务。实现按上述顺序进行，公共 SDK 扩展和未知接口参数必须先核实，不能以推测补齐协议。

## 本轮执行记录

- 已实现区域配置、场景注册表、真实 SDK iframe 会话、具身智能列表及片段适配、通用收集操作、独立 tracking 开关、路由入口与参数表单。
- 已补齐配置教程与主项目测试路由入口；按用户后续要求移除独立 HTML 示例，Demo 不嵌入工作台。模拟适配器已移到测试页目录并移除 SDK 导出，SDK 入口恢复原样。用户明确继续使用类型范围投递和面板自主接收，不实施核心扩展。
- 已修复主题/语言变化重置草稿、面板重试旧定时器残留与 READY 未失效；覆盖对应行为回归。
- 原实现验证记录：22 个文件、110 项通过；变更范围 Prettier、ESLint、类型检查和 Demo 构建通过。后续按用户要求移除适配器的 SDK 发布，验证以调整后的检查记录为准。
- 全量测试结果为 140 个文件通过、8 个失败，1085 项通过、30 项失败，涉及本次未修改的模板、商户、数据集、公共会话等模块。全量 ESLint 有 30 个错误及 5 个警告，集中在 .temp 脚本及既有测试。未将其混入本需求修复。
- 用户要求暂缓已有对象名称/标签的跨侧同步归属，差异已在需求及教程记录，不宣称此项完全同步。
- 真实登录任务、浏览器视觉验收及 Network 人工核对未执行；没有使用虚构业务任务或绕过鉴权代替验收。所有 Git 提交由用户操作。

## 基座职责调整

最新接线形式：initScenarioMessageHandler 一次配置 Client、任务样本和回调；initData、distributeData、标注/片段/时间发送和计时均无参调用。每个 Viewer 使用独立示例变量避免跨样本共享。initData 使用 Client.api.queryAnnotations 查询真实历史结果，不再以空模拟结果初始化；查询完成前不允许通用收集。计时返回 destroy，Viewer 在切换样本或卸载时调用。新增验证覆盖 API 查询、变量隔离、迟到结果和计时返回句柄。

目录为 components 与 embodied 平级。按用户进一步反馈，scenario.js 仅作为无状态通信 utils：按消息逐个传递原始 payload，发送调用者提供的数据，直接调用 startActivityTracking 并返回销毁函数。已删除 runtime、snapshot、tracking 生命周期封装及其测试。状态、回显、开关、参数校验和清理由场景自己决定；EmbodiedViewer 仅保留本测试页需要的最小实现。SDK 发布内容不变。
