# 跨场景接入测试工作台设计

## 面板自主初始化调整

具身智能废止 SCENARIO_DATA_INIT。对象、片段、全局标签面板分别查询 FRAME、SEGMENT、GLOBAL；属性复用片段中继。对象和片段各发送初始化后的完整 PLATFORM_STATE_CHANGE，场景分区合并；GLOBAL 不进入场景状态，只在收集返回。场景移除查询/广播 initData。查询失败保持收集不可用，切样本忽略过期响应。其余场景协议和 SDK 发布范围不变。本节替代历史初始化设计。

## 目标与已确认边界

本工作台用于补齐平台开发者对业务连贯性的感知，并提供场景侧可复用的接入路径。完整需求以 [测试工作台需求](../../../src/views/scenario-iframe/test/requirements.md) 为准。

采用配置驱动的场景宿主，通过正式 SDK 创建真实平台 iframe。通用 Viewer 保留可选列表能力，EmbodiedViewer 本轮仅接线，不实现完整操作界面或专业绘制器。通用操作只收集和校验，不执行真实保存、质检写入或样本进度变更；此限制不影响平台面板自身及个性化组件。计时独立开关转交场景实例控制真实 tracking。

## 方案比较

| 方案                          | 评价                                   |
| ----------------------------- | -------------------------------------- |
| 配置驱动宿主与正式 SDK iframe | 采用；贴近外部接入，可共享场景接入 JS  |
| 测试页直接导入业务面板        | 不采用；跳过 iframe 接入与消息链路验证 |
| 单独复制测试面板              | 不采用；容易与正式业务偏离             |

## 职责与配置

- test/index.vue：路由上下文、场景配置解析和页面编排。
- CommonHeader：默认收集操作、tracking 开关、动态面板按钮和插槽。
- CommonViewer：列表及 CRUD、选择事件和插槽，不理解场景特有协议。
- CommonIframe：DOM 容器与 SDK 创建、关闭状态，业务面板不直接导入。
- 场景配置：header、viewer、panels 固定区域，声明头部和查看器组件、面板身份、px 宽度、地址参数及创建时机。必要收集参与者由场景接入配置按用途独立声明。
- 场景接入 JS：协议适配、初始化、运行时状态与面板双向同步，可被测试页和外部场景共用。

Header、Viewer 可选择通用组件或场景封装并保留插槽。Viewer 占据剩余空间并支持最小宽度；右侧 panels.items 按配置顺序以 px 宽度排列，每个面板独立纵向滚动，空间不足时右侧内部横向滚动。首版不实现二维数组、多行高度权重或任意嵌套布局。

panels.items 默认由 CommonIframe 承载，无需重复 component、type。每项声明唯一 id、layoutId、platformType、width、query、createBy；query 不覆盖任务、样本及布局身份。

createBy 支持 init 与带文案的 button 描述。宿主派生按钮描述及事件交给 Header，Header 不扫描配置或管理 iframe。同一节点只创建一个实例；关闭释放空间，重新打开回到配置顺序位置。必要收集规则与布局分离，必需面板未打开不能误报成功。

## 数据流与生命周期

URL query 或参数入口提供 taskId、itemId，宿主统一补充 mode、语言及主题。通过 SDK createIframe 打开现有 scenario-iframe 面板路由，业务 READY 后按各自契约初始化。

Viewer 事件交给场景适配器维护状态并发送消息；平台操作消息同样由适配器处理，再回传权威状态。具身智能分别初始化标注对象、操作片段、动作属性、全局标签，特别处理两个 label 身份实例，避免按身份广播放错数据。

通用暂存和提交使用 collectData，检查必要参与者、回执与分区，不调用 saveAnnotations/submitAnnotations 等写入聚合方法。质检只复用已存在的收集契约，无能力时明确不可用。自定义组件可自行使用真实业务方法。

上下文切换、离开页面时释放 SDK、iframe、异步等待和 tracking；忽略旧上下文的迟到结果。业务加载、失败、空数据、收集超时分别处理，不伪造成功。

## 第一阶段与验证

本轮只贯通 embodied 四个正式面板、Viewer 生命周期接线、scenario.js 具名流程入口、通用收集和场景侧 tracking。EmbodiedViewer 不提供完整列表、片段和播放操作界面，这些在用户后续调整面板时逐步增加。

测试重点为配置编排、必要参与者检查、状态和消息闭环、重复创建/销毁、上下文隔离与不写入边界。布局通过浏览器验证深浅主题、满屏、窄面板及滚动。Demo 仅提供配置说明和主项目测试路由入口，不嵌入工作台或维护另一套 SDK 演示。可复用 JS 适配器保留，供场景侧接入。

Git 提交由用户操作，代理不执行提交。

## 实现补充

SDK 入口及核心发送和回调不调整，两个 label 面板继续按 FRAME 包装与全局数组载荷选择接收。具身智能代码在 test/embodied，config.ts 只声明布局。scenario.js 仅提供无状态的消息分发、初始化和标注/片段发送入口，以及直接调用 startActivityTracking 的小段示例；不创建场景实例，不维护 runtime、snapshot、payload 校验或计时开关。Viewer 自行决定状态管理、回显、校验及生命周期。所有测试逻辑不进入 SDK 发布包。

后续语义化调整：每个 Viewer 用 createScenarioExample 分配独立的 Client、INIT_DATA、DATA 变量作用域，只有 initScenarioMessageHandler 一次传入 SDK、上下文与回调，其他业务函数无参。initData 通过既有 queryAnnotations 查询全部标注分区，distributeData 在查询与面板 READY 完成后分发。startScenarioTracking 返回 destroy，并明确建议切换样本或销毁界面时调用一次。

最终边界：上述变量与 distributeData 均仅保留在 scenario.js 内部，外部只使用业务方法及 initData 返回结果，不通过 DATA 填写通信参数。READY 回调也在本文件内部接线；所有发送不指定 target，直接广播给 platform。

用户已明确暂缓已有对象名称/标签的跨侧同步归属决策。保留当前正式面板的表单所有权，并在测试需求与教程中记录待体验差异，不新增身份同步协议。
