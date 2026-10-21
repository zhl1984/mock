# 场景标注 iframe 需求

## Demo 开发说明维护

- 右下角开发约定按 2.1 出站通信、2.2 入站自定义消息、2.3 按需收集排列；接收 panel 使用 `props.registerMessageHandler` 注册，并在卸载时调用注销函数。
- 收集示例和回执说明使用 `{ status, message, data? }`，未握手参与者不进入汇总；汇总额外包含 `iframeId`、`platformType`，业务 API 方法不属于通讯类型。
- 通讯列表区分 SDK 内置类型和 Demo 布局注册的业务消息；自定义 type 由接收端按来源和类型处理。验收对照当前 SDK 和布局注册表检查说明，不修改 layouts/templates 实现。

## 质检审核

- `reviewSample(input, overrides?)` 统一执行通过或驳回：通过传 `{ reviewResult: "APPROVED" }`，驳回传 `{ reviewResult: "REJECTED", reason, feedbackType }`，类型与底层接口一致。
- 默认使用 `params.taskId` 和 `params.itemId`，支持单次覆盖，不修改默认上下文；只调用审核接口，不隐式收集或保存问题。
- 审核接口成功后返回 `true`；通过 `try/catch` 记录并原样抛出异常，不依赖尚未定义的响应业务数据。Demo 展示两种操作，方式二直接展示同一方法源码；layouts/templates 不修改。
- 验收覆盖两种审核参数、上下文覆盖、成功状态和失败透传。

## 提交标注两阶段流程

### 保存质检问题

- `saveQualityIssue(overrides?)` 收集一次 `quality-submit` 回执，先检查全部 `status`；失败时不保存。
- 每项回执的 `data` 为一条问题，不转换业务字段，依次调用 `api.saveQualityIssue(taskId, data)`；此处 `taskId` 为当前质检任务 ID，可单次覆盖。
- 全部成功返回 `true`；无参与者无需写入，也返回 `true`。整个流程通过 `try/catch` 记录并原样抛出异常，失败后不继续保存后续问题；此前已保存的问题不回滚，不代表审核通过或驳回。问题 ID 仅由纯 API 返回，便捷流程不汇总。
- Demo 展示等价流程，layouts/templates 不修改。验收覆盖校验拦截、顺序保存、失败中断与上下文覆盖。

- `client.submitAnnotations(overrides?)` 面向提交标注场景，仅收集一次 `annotation-submit` 数据，使用回执的 `status` 和 `message` 校验。
- 暂存和提交均提取各回执的 `data.frames`，按回执顺序合并成 `{ frames }`，只保存一次，不将回执元数据传给接口，不去重或改写帧内容。
- 提交校验失败不保存、不提交；通过后调用 `api.saveAnnotations(taskId, itemId, input)`，返回 `true` 才调用 `api.submitSample(taskId, itemId)`。
- Demo 方法二直接展示 SDK 方法的完整 `toString()` 源码（其中 `this` 指客户端实例），避免手写流程漂移；发布压缩构建时展示的也会是压缩后的源码。
- 两阶段使用相同任务、样本上下文，支持单次覆盖；不修改默认上下文。保存返回 `false` 或任一步异常均视为失败，只有保存和提交均成功才完成。
- 整个流程使用 `try/catch`，收集数据格式导致的运行时错误及保存、提交异常统一记录并原样抛出，不吞掉错误。
- Demo 同时展示便捷流程和等价的纯 API 流程；layouts/templates 暂不接入。验收覆盖校验拦截、保存失败中断、顺序执行和提交异常透传。

## 工作台新版 API 组合入口

- `api.ts` 通过 `scenarioIframeApi` 集中提供 `src/api/scenario-iframe.ts` 的任务、标签配置、帧、资源、标注结果、质检记录、问题保存、样本提交、审核和医疗查询接口，并导出对应类型。
- 本阶段只整理请求入口，不接入布局、模板、消息管理器或 SDK；现有导出及参数输出流程继续保持兼容，不自动发起新请求。
- 新接口参数、响应、业务码及错误处理遵循 `场景工作台交互接口设计v0.8-1010.md` 和底层 API；不包含其他模块负责的心跳，不在组合层猜测未定义的医疗元数据或审核响应。
- 验收：可从页面 `api.ts` 获取全部新版接口与类型，类型检查通过，既有页面 API 测试与消息收集测试继续通过。

## 按需收集协议（取代实时场景状态缓存）

- 场景只负责调度，不解析、缓存 `PLATFORM_STATE_SYNC`；该消息保留供业务 `onMessage` 或平台间中继使用。
- 统一发送 `COLLECT_DATA`，payload 为 `{ purpose }`，purpose 支持 `annotation-draft`、`annotation-submit`、`quality-submit`。
- 平台通过 `collectHandlers[purpose]` 注册处理函数；存在函数则立即握手 `accepted: true`，随后执行并回复 `{ valid, data, errors? }`。未注册则不参与，回复 `accepted: false`。
- 每个 iframe 独立握手和回执，握手默认 200ms，业务回执默认 5 分钟。未响应/拒绝的 iframe 跳过，全部不参与返回空数组；已接受者超时、异常、无效回执或校验失败则本次操作失败。
- 返回结果按 iframe 实例保留平台类型和数据，不以类型作为唯一键。重复回执不重复汇总；iframe 被移除或客户端销毁时，结束相关等待。
- `collectData(purpose, options)` 只收集；模板负责格式化响应数据；`client.api.saveAnnotationDraft(data)`、`client.api.submitAnnotations(data)`、`client.api.submitQuality(data)` 是纯请求入口；`client.saveAnnotationDraft()`、`client.submitAnnotations()`、`client.submitQuality()` 是先收集、再调用对应 API 的便捷流程。接口尚未提供时通过 console.log 输出用途和汇总参数，并提示未调用 API，不代表持久化成功；平台不各自上传。
- 布局通过管理器的 `registerCollector(purpose, handler)` 注册业务收集/校验，卸载时注销。暂存不执行提交校验；提交由面板按自身规则校验并返回错误，通用管理器不猜测业务规则。
- 验收覆盖：只汇总接受者、无参与者、部分握手超时、接受后业务超时、校验失败、同类型多个 iframe、及时业务回复、重复/迟到回执、销毁与移除，以及平台状态消息不再缓存。

## 本地 ScenarioDemo

- 暂存、提交默认直接调用 `saveAnnotationDraft()`、`submitAnnotations()`；自定义流程先调用 collectData，再调用自定义请求或 client.api 中的纯请求方法，异步返回 `{ success, message }`。当前接口未统一，两方法通过 console.log 输出用途和汇总参数，返回参数输出完成提示，不代表持久化成功、不缓存业务快照；未来接口在统一入口维护。操作期间禁用提交按钮，异常同样显示失败。
- 质检和质检历史通过 `createIframe` 在独立模态弹窗中打开，保留右侧主面板；关闭或切换任务时移除 iframe 登记及窗口，Esc 同样清理。URL 沿用当前任务和样本，使用对应质检布局。

- 左侧标注区下方增加 300px 高的实现代码展示区，代码内部滚动且支持复制。独立 script 负责展示，默认展示客户端初始化及回调；操作时切换到对应真实函数源码，不改变业务通信。复制不可用时提供明确提示及手动复制方式。

- 初始化 `ScenarioMessageClient` 时注册 `onAnnotationsRemove` 和 `onAnnotationActive`。平台删除通知复用本地删除入口，清理列表、选中项及编辑状态，并以 delete 动作同步各面板；平台激活通知只选中并展示对应行，不回发 active，避免消息循环。

- 主题按钮同时更新 Demo 根页面背景、文字及原生控件的明暗主题。session 除连接参数外保存 `theme`，主题独立于连接字段恢复（任务、样本为空也可恢复），非法或缺失主题回退浅色；恢复主题早于自动创建 iframe。标注数据仍不缓存。

- Demo 占满当前视口，页面整体不滚动；左右模块使用剩余高度，标注表格和平台 iframe 填满各自控制区下方的空间。表格、平台内容及展开的配置/编辑区域内部允许滚动，较小视口下不将页面撑高。

- “切换主题”按钮位于左侧场景操作区，由场景在 light/dark 之间切换，通过 `client.setTheme()` 广播给平台 iframe；嵌入面板只接收主题，不提供主题切换入口。按钮显示当前主题，后续加载面板沿用当前上下文，不重置为浅色。此按钮用于测试平台主题通信，Demo 原生控件随宿主主题切换。

- 场景接入流程在同目录的 `场景接入通讯.md` 中由用户逐步规划，面向其他场景开发者说明初始化和事件处理；不在 Demo 增加占位 script，不预设流程实现。

- 右侧连接表单与使用说明收纳在默认折叠的“平台配置”区域，按需展开；最终生成的 URL 与“加载平台”按钮放在折叠区域外，始终可见。外部按钮通过 form 属性提交连接表单，保留必填校验；校验失败时展开配置以便填写。折叠不销毁字段、不影响 session 缓存或已加载 iframe。

- 不提供“返回标注面板”快捷按钮；需要重新打开标注面板时，通过右侧布局选择和“加载平台”操作完成。

- 首次进入时 taskId、itemId 为空。使用当前标签页的 sessionStorage（`scenario-demo:v1`）只缓存主题、连接表单字段及生成的 URL；标注列表、选中标注和平台最近状态不写入 session。刷新后恢复有效 URL 参数并自动加载 iframe，标注列表从当前页面初始状态开始。未确认的编辑表单不缓存；缓存损坏时回退初始状态并在页面提示，存储不可用时继续支持内存调试。

- Demo 同时作为其他开发者的接入示例，脚本仅分为两个职责区域：“Scenario 场景流程”包含场景状态、标注增删改选、保存/质检入口、iframe 创建及消息收发、数据快照；“Demo 辅助功能”包含 session 缓存、连接表单联动、DOM 渲染、编辑表单与事件绑定初始化。辅助功能不是平台接入协议的一部分，开发者可独立阅读场景流程了解通信方法和数据结构。
- 内存快照仅包含场景 annotations 和 activeId；暂存和提交按需收集平台数据，业务状态不缓存到 session。

- `ScenarioDemo.html` 是本地交互与消息联调入口，通过 Vite 的 `/src/views/scenario-iframe/ScenarioDemo.html` 访问，不增加业务路由或生产构建入口。
- 左侧显示“标注列表”，字段为 `annotationId`、`annotationType`、`annotationName`；支持单选、新建、编辑和删除。初始为空，ID 必填且唯一，编辑时 ID 不变。
- 标题右侧提供暂存、保存、质检、质检历史、创建一个新的标注。Demo 暂存和提交通过 SDK 输出汇总参数到控制台，并提示未调用 API；调试通信时查看 messages 模块已有日志。
- 右侧通过 scenarioType、layoutId、mode 下拉框和 taskId、itemId 输入框配置同源平台地址，默认提供 health/label-panel 路由示例。布局选项随场景联动（health：label-panel、qc、qc-history；road：road-2d），完整 URL 只读预览；任务和样本必填且不能只有空白，路径参数编码后再拼接。字段变更只更新预览，点击加载后生效，iframe 业务身份与所选布局匹配。质检和质检历史使用相同任务、样本的 health/qc 与 health/qc-history 布局；切换保留已打开 iframe，重新加载地址时清理旧 iframe 和状态。
- 复用 ScenarioMessageClient 新增、全量同步和中继能力；iframe load 后补发上下文和当前标注。接收消息校验窗口、origin、channel、version 和业务身份，处理删除、激活并缓存标签面板状态。选中行仅改变场景选中项，不虚构平台尚未支持的入站激活协议。
- 用户明确要求本地测试，使用原生 HTML 控件和最少分栏样式，不接入应用样式、国际化或后端。平台 iframe 仍运行现有页面，其鉴权和接口行为保持现状。
- 验收：列表增删改选更新缓存和页面提示；重复/空 ID 无法提交；编辑取消不改变数据；质检切换正常；可信消息可处理和中继，不可信消息忽略；保存无后端请求；Demo 提示参数已输出，控制台包含用途和汇总参数。

## 功能目标

场景通信 SDK 使用固定文件名 IIFE 文件，外部通过普通 `<script src="/sdk/scenario-client.js">` 引入，并从 `window.ScenarioSDK.ScenarioMessageClient` 获取客户端。SDK 不依赖应用 hash chunk；Demo 和接入文档均使用该全局方式。

场景标注 iframe 为外部标注场景提供标签、对象、属性和质检等通用业务面板。通用平台负责业务数据和持久化；场景工作台负责查看器、绘制器、平台 iframe 容器以及跨 iframe 消息中继。

## 数据职责

属性模板使用 null/undefined 表示没有激活对象，隐藏表单并显示“请创建或者选择一个对象，这里会展示当前对象的属性信息。”。已选对象的空属性对象 `{}` 仍展示表单，允许首次填写；切换对象时清理旧校验错误。

标签面板的 `annotationId` 变化时发送 `annotation-activate`，布局映射为 `ANNOTATION_ACTIVATE`，载荷 `{ annotationId }`。`null` 表示取消激活，Demo 更新或清空行选中，不回发 active，避免循环。状态快照缓存不能代替激活通知。

对象激活变化时同步标注选择：切换到对象默认激活其第一个标注，空对象的 annotationId 为 null；取消对象激活或删除当前对象同时清空 objectId、annotationId，不自动选择其他对象。删除非激活对象保留当前选择，标签切换清空对象时也清空标注选择。

`ScenarioAnnotationsSyncPayload` 按动作约束字段：`sync` 必须提供 `annotations`，`annotation` 可省略；`add/update/delete/active` 必须提供单条 `annotation`，`annotations` 可省略。单条动作基于现有 state 增删改选；只有 `sync` 整体对账列表、清理过期关联和无效激活 ID，保留空对象与属性，不为未关联标注创建对象。

标注同步按 `action` 分发：`add` 去重并为未关联标注分配对象；`update` 只更新完整标注数据，保留对象关系和属性；`delete` 根据全量列表清理失效关联及失效选中标注，保留空对象且不重新分配；`active` 更新选中标注及所属对象、标签，不创建对象。激活未关联标注时清空对象选择，空或无效标注清空标注与对象选择。Demo 行选择发送 `active`。

对象允许不选中：再次点击当前对象发送 `active-change(null)` 取消激活。删除当前对象时清空激活 ID，不自动选择其他对象；删除非激活对象保持原选择，删除最后一个对象后同样保持空选择。对象或对象下的标注被删除时，标签面板通过 `annotation-remove` 通知场景删除对应标注；删除对象一次性发送其全部关联标注 ID。

`ScenarioMessageManager` 将 `ANNOTATIONS_SYNC` 的完整载荷保存为 `annotationInfo`，整体替换并作为同名 prop 透传到布局，未收到消息时为 `null`。保留 `action`、`annotation`、`annotations`，不在管理器按动作处理业务；`LabelPanel` 监听完整信息，使用其中的全量列表同步状态，各场景可根据动作和当前标注细化业务。

对象模板默认在每个对象的名称和操作按钮下方展开其 `annotations` 列表，逐条展示关联标注 ID；无关联标注时不渲染列表，但保留对象。长 ID 自动换行，列表随对象数据更新，不新增接口或标注操作事件。

LabelPanel 的标注同步业务直接集中在 `syncAnnotationState` 方法中，包含失效关联清理、新标注识别、归属和状态更新，不再拆成对象刷新与对账工具两层。

新对象使用 `src/views/scenario-iframe/utils.ts` 的 `createObjectUuid()` 生成 ID；名称由 `createObjectName(labelName, objects, labelId)` 生成，只统计当前标签下符合 `labelName + 数字` 的对象并取最大数字加一。

`PLATFORM_STATE_SYNC` 是可选业务消息，场景不解析或缓存；通过 onMessage 自定义处理或中继至其他平台。

通用平台是标注数据唯一持久化来源，负责任务相关数据查询、对象属性编辑、质检、保存和提交。场景工作台只维护绘制过程的临时状态，不独立保存业务标注结果。

场景新增、编辑、删除及初始化统一调用 `syncAnnotations` 发送 `ANNOTATIONS_SYNC`，载荷为完整场景标注快照，不再提供单条新增消息。LabelPanel 内部先建立当前标注 ID 集合，遍历展平的 objects 过滤失效标注关联，保留所有对象（包括空对象）和属性，并收集已有关联 ID。未关联的标注按 ID 去重；没有未关联标注则结束，没有激活标签也结束。有激活标签时，将全部未关联标注追加到激活对象；无有效激活对象时创建一个对象，关联这些标注并将 labelKey 设为当前标签 ID。标签切换不重建对象列表，重复全量同步不会重复创建或追加。

## 路由和权限

路由为：

```text
/scenario-iframe/:scenarioType/:taskId/:itemId?layoutId=<layoutId>&mode=annotation|quality|view
```

- `scenarioType`：大场景类型，例如 `road`、`health`。
- `taskId`、`itemId`：任务和样本上下文。
- `layoutId`：同一场景的具体布局，例如 2D、3D 或独立质检布局。
- `mode`：当前页面模式。

路由使用隐藏的 `fullscreen` 布局，必须设置 `meta.requiresAuth: true`，不进入菜单、Header、侧栏和面包屑。入口先校验 `scenarioType`、`taskId`、`itemId` 和 `layoutId`；缺少任一参数时不得请求接口或解析布局，整页展示“暂无数据，无法打开面板，缺少必须参数”。

当参数完整但找不到 `scenarioType + layoutId` 对应布局时，展示“未找到对应场景布局，无法打开面板”。

## 场景布局注册与模板编排

布局由前端 TypeScript 注册表维护，而不是后端 JSON。每一个 `scenarioType + layoutId` 对应一个场景布局组件；布局组件负责组合通用模板和处理页面级状态，通用消息管理器由入口统一包裹布局组件。目录结构：

```text
templates/            # 可复用业务模板组件及其懒加载注册表
layouts/
  api.ts                # 汇总现有 src/api，向所有布局提供统一业务调用入口
  health/
    LabelPanel.vue   # 医疗标签面板的模板组合和消息编排
    qc.vue
    QcHistory.vue
    index.ts           # health 下 layoutId 到布局组件的注册
  road/
    Road2D.vue
    index.ts           # road 下 layoutId 到布局组件的注册
  index.ts             # 导出 { [scenarioType]: scenarioLayoutCollection }
messages/
  ScenarioMessageManager.vue # 平台消息生命周期、事件监听与入站状态透传
  base.js              # 场景端和平台端共享的监听生命周期与异步回执基类
```

`templates/index.ts` 使用 `defineAsyncComponent` 显式注册受控模板组件。`layouts/index.ts` 和各场景注册文件同样通过受控的懒加载组件引用完成注册，不使用运行时字符串动态 import。

全部布局注册表结构：

```ts
{
  [scenarioType]: {
    [layoutId]: {
      scenarioType,
      layoutId,
      platformType,
      component,
    }
  }
}
```

`index.vue` 根据 `scenarioType + layoutId` 查找并渲染布局组件。布局的分栏、比例、局部样式和模板嵌套由对应 `.vue` 文件表达，未知布局不得渲染。

当前布局的模板组合为：`health/label-panel` 使用标签模板包裹对象模板，并与属性模板并列；`health/qc` 使用质检模板；`health/qc-history` 使用质检历史模板；`road/road-2d` 使用标签、对象和属性模板。布局只能通过 `templates/index.ts` 的受控注册表引入模板。

所有布局调用后端能力时统一使用 `api.ts`。该文件只组合现有 `src/api` 的公开函数：标签和任务标签配置来自 `annotation-task`，标签定义属性来自 `label`，任务详情作为当前标注数据入口，质检列表和提交分别来自 `annotation-task` 的质检记录与提交接口。当前项目尚无保存标注、提交标注底层 API，不能在 facade 中猜测接口路径；待底层 API 补齐后再加入统一封装。

通用模板只暴露明确的 props 与业务事件，不依赖场景、iframe 或 `postMessage`。Vue 自定义事件不会自动冒泡：嵌套模板必须在其父模板中显式监听后再 `emit` 给上层。例如 `object-form` 发出 `select-object`，嵌套它的 `label-form` 监听并继续发出同名事件，最终由场景布局组件接收。

`platformType` 标识当前 iframe 在场景中的业务身份，例如 `label`、`qc` 或 `qc-history`；它用于创建 `PlatformMessageClient`，不得从模板组件或 URL 临时推断。

`index.vue` 使用 `ScenarioMessageManager` 包裹动态布局组件。管理器封装 `PlatformMessageClient`，并通过 scoped slot 向 `index.vue` 提供两类受控数据：事件监听器和入站状态；`index.vue` 再将它们作为 `v-on`、`v-bind` 绑定到具体布局组件。具体布局和模板按自身业务 `emit` 事件，嵌套模板仍由父组件显式转发。`ScenarioMessageClient` 只属于顶级场景工作台侧；布局和模板不得直接调用任一消息客户端或访问其他 iframe。

插槽参数不自动绑定到布局，必须由上述 `v-bind` 和 `v-on` 显式消费。`messageListeners` 使用原始事件名（如 `state-change`）作为键，不能预先转换为 `onStateChange`，避免 `v-on` 重复添加监听器前缀。

布局注册项维护该布局允许的 `messageEvents` 映射，将布局事件名映射到场景消息 `type`、`target` 与可选回执策略。管理器只为该映射生成监听器，避免把任意事件透传为跨 iframe 通信。入站标注、主题国际化上下文和收集请求以明确的布局 props 形式提供，布局可选择接收；不存在的 prop 不得被注入。

## iframe 注册与通信身份

场景通过 `ScenarioMessageClient.createIframe(src, options)` 创建平台 iframe。每个 iframe 必须登记业务 `type`，目前支持：

```text
label | object | property | qc | qc-history
```

创建后写入：

```html
data-scenario-platform="true" data-scenario-platform-type="<type>"</type>
```

场景内部维护已登记 iframe、其窗口和允许的 `targetOrigin`。普通场景消息默认广播给所有已登记平台 iframe；需要定向时以具体 `type` 作为目标。

## 主题和国际化上下文

初始上下文通过 URL 的 `theme`、`locale` query 参数传递。`createIframe` 仅为缺失参数补入当前 context，保留显式参数及其他 URL 内容，不在创建或 load 时发送上下文消息。入口 `index.vue` 在初始化时读取参数并设置运行时主题和语言，缺失、非法或重复参数回退项目默认值，不写入用户持久偏好。后续变化通过 `setContext` 消息处理，入口不重复用 URL 覆盖消息更新。

场景维护统一的 `{ theme, locale }` 上下文，其中 `theme` 为 `light` 或 `dark`，`locale` 为语言标识。场景使用 `setContext()`、`setTheme()` 或 `setLocale()` 更新上下文，并通过 `SCENARIO_CONTEXT` 广播给全部已登记平台 iframe；新 iframe 通过 URL 获得初始上下文。

平台 iframe 不读取场景的 DOM、Pinia 或本地主题状态。`PlatformMessageClient` 收到 `SCENARIO_CONTEXT` 后调用 `onContextChange(context)`，由 `ScenarioMessageManager` 统一应用主题 class、组件主题令牌和 i18n locale。

### ScenarioMessageManager 当前实现约束

`ScenarioMessageManager` 收到 `SCENARIO_CONTEXT` 后直接处理运行时全局环境，不再通过 `messageProps.context` 向 layout 透传。管理器会移除根节点已有的 `theme-light`、`theme-dark` class 后应用当前主题，并将 locale 写入全局 `i18n.global.locale`。

主题或语言缺失、非法时分别回退为 `light` 和 `zh-CN`。这次处理只改变当前 iframe 运行时状态，不调用主题 Store 的持久化 action，也不写入 localStorage、Cookie 或其他持久化介质；场景与平台的完整主题/i18n 联动待后续协议完善。

主题 Store 保留 `setThemeMode(mode)` 的用户偏好持久化行为，并额外提供 `setRuntimeThemeMode(mode)` 供 iframe 上下文临时切换。国际化模块提供 `setLocale(locale)` 统一处理运行时语言和非法语言回退。

## 消息协议与安全

布局事件在 `ScenarioMessageManager` 发送前使用已有深拷贝工具生成独立业务数据快照，去除嵌套普通对象、数组中的 Vue 响应式代理，避免 `postMessage` 结构化克隆失败。普通发送和回执请求使用同一处理；消息仍须为可结构化克隆的数据，不允许函数或 DOM 节点。回执请求采用握手确认和业务回执两阶段处理。

开发环境通信日志分两行：第一行显示 `[scenario-iframe] ${sender} postMessage`，消息 type 使用加粗、背景色及圆角标签，targetOrigin 使用同色边框标签；scenario 使用 Ant Design 默认品牌蓝 `#1677ff`，平台身份（包括 label、qc 等）使用默认成功绿 `#52c41a`。第二行输出原始 message 对象。日志样式仅用于控制台，不依赖页面主题或 DOM；生产环境不输出。

所有消息使用：

```ts
{
  channel: "scenario-annotation",
  protocolVersion: "1.0",
  source: "scenario" | "platform" | "label" | "object" | "property" | "qc" | "qc-history",
  target: "scenario" | "platform" | "label" | "object" | "property" | "qc" | "qc-history",
  type: string,
  receiptId?: string,
  handshakeId?: string,
  payload?: unknown
}
```

`source` 和 `target` 是业务消息路由字段，不用 origin 表示业务身份：

- `source: "scenario"`：顶级场景工作台发出的消息。
- `target: "platform"`：广播给所有已登记平台 iframe。
- `source/target: "label" | "object" | ...`：具体平台 iframe 的业务身份和定向目标。
- `target: "scenario"`：交由顶级场景处理。

`event.source` 和 `event.origin` 仍必须校验，用于确认消息来自已登记 iframe 或顶级场景窗口；即使所有应用部署在同域，也不能把 origin 当作业务角色标识。浏览器 `postMessage` 必须使用明确 `targetOrigin`，不得使用 `*`。Token、Cookie 和密码不得写入 URL 或消息 payload。

## 场景中继与平台间通信

平台 iframe 不直接访问其他 iframe 的 `contentWindow`。平台 A 向平台 B 发送消息时：

1. A 通过 `PlatformMessageClient.postToPlatform(target, type, payload)` 发给顶级场景。
2. 消息携带 `source: "<A-type>"` 与 `target: "<B-type>"`。
3. 场景验证 `event.source`、`event.origin` 及消息 `source` 是否等于已登记 iframe 的 type。
4. 场景只向目标 type 的已登记 iframe 转发，并排除发送者避免回环。

平台发往 `target: "scenario"` 的 `ANNOTATION_REMOVE` 和 `ANNOTATION_ACTIVATE` 由场景调用对应绘制器回调处理。

## 异步回执

`ScenarioMessageClient` 初始化支持 `options.onMessage(message)`：可信且目标为场景的业务消息在内置处理后交给该回调，包括自定义消息类型。握手、已消费回执和转发至其他平台的中继消息不进入回调；不可信来源消息不得触发回调。

客户端在构造函数中注册消息监听，不再提供 `init()`；创建实例即可通信。`destroy()` 移除监听并清理等待任务，销毁后需要重新创建实例。

`post(type, payload, options)` 是底层统一发送方法：

- 未提供 `receiptId` 时为单向消息，返回 `undefined`。
- 提供 `receiptId` 时通过 `MessageReceiptManager` 创建 Promise。

`request(type, payload, options)` 自动生成 `<type>-<random>` 格式的 `receiptId` 和握手标识。接收方必须立即返回 `RECEIPT_HANDSHAKE`，载荷包含 `handshakeId`、`receiptId`、`accepted` 和可选 `reason`；只有 `accepted: true` 才进入业务回执等待。握手默认超时 200ms（不建议低于 100ms），业务回执默认超时 5 分钟，均可由请求选项覆盖。需要回执的请求应在 iframe `load` 且接收方完成 `PlatformMessageClient` 构造 后发送。

回执管理器按 `receiptId` 累计响应，收齐握手成功目标的业务回执后才 resolve。广播请求中拒绝或握手超时的目标不阻塞其他目标；没有任何目标握手成功时 reject。广播请求 resolve 为响应数组，单目标请求 resolve 为单个 payload。握手超时、业务回执超时、客户端销毁、目标移除或没有匹配目标时必须 reject，迟到和重复消息必须忽略。

`ScenarioMessageClient` 和 `PlatformMessageClient` 继承 `BaseMessageClient`。基类统一维护浏览器消息监听生命周期、握手、两阶段超时、回执等待、回执消费和销毁清理；子类只实现不同的消息发送目标、接收来源安全校验和业务消息分发。两端必须使用兼容的握手协议版本，避免旧客户端不回复握手导致新客户端超时。

## 数据收集与保存提交

场景对所有平台 iframe 广播收集消息。参与收集的 iframe 返回：

```ts
{
  valid: boolean,
  data?: object,
  errors?: Array<{ field?: string; message: string }>
}
```

纯查看或不参与收集的 iframe 在握手阶段拒绝或不响应，场景跳过；已接受者必须回复业务结果。

- 保存：收集当前数据，不要求业务校验通过。
- 提交：各参与 iframe 自行校验并展示错误；任一 `valid: false` 时场景不得提交；全部通过后组合场景标注、标签、对象属性和质检数据。

## 状态、接口与验收

### 标签面板统一状态

`LabelPanel` 维护本地状态，仅在收到相应用途的收集请求时返回快照，不深度监听并发送完整状态。

健康场景的 `label-panel` 在本地维护标注业务状态，按需收集时返回 data，结构如下：

```ts
{
  labelId: number | null,
  labels: Array<{ id: number; label: string }>,
  objectId: string | number | null,
  objects: Array<{ id: string | number; label: string; annotations: string[]; form: object; labelKey: number }>,
  annotationId: string | number | null,
  annotations: object[]
}
```

模板组件发出业务事件，label-panel 在本地处理；布局通过 registerCollector 注册按需收集及校验，不自动发送 PLATFORM_STATE_SYNC。

属性模板复用全局 `DynamicFormPanel`。`label-panel` 保存 `getScenarioLabelListApi` 返回的完整标签配置，并将当前标签的 `attributes` 及当前对象的 `form` 透传给属性模板；属性模板只负责把属性配置转换为动态表单 schema，并上报字段变化。

页面必须处理加载中、空数据、参数无效、布局不存在、配置加载失败、通信来源不可信、协议不兼容、收集超时、校验失败、保存失败、提交失败和权限失效。无有效上下文时不得保存或提交。

所有后端请求托管在 `src/api/`，页面、模板和消息客户端不得直接使用 Axios 或 `http`。至少验收：参数/布局空状态正确、布局可按需懒加载并渲染、消息可广播和定向中继、未登记窗口消息被丢弃、多 iframe 回执不会提前完成、保存不强制校验、提交会阻止校验失败数据。

API 统一维护于页面根目录 api.ts，集中封装现有 src/api 公共请求，沿用通用平台的统一鉴权、Cookie 和错误处理。布局与 SDK 共用同一合集；client.api 仅显式映射 saveAnnotationDraft、submitAnnotations、submitQuality、approveQuality、rejectQuality 五个写入和审核方法，不暴露其他查询接口。未接入的写入接口继续输出参数，真实接口接入后复用 src/api。现有 submitScenarioQualityApi(taskId) 保持任务质检提交语义。

### 质检最终审核

质检模式下，平台审核标注任务并通过 `submitQuality()` 收集、提交质检意见；最终审核决定使用两个独立方法：`approveQuality(data)`（通过质检）、`rejectQuality(data)`（驳回质检）。这两个方法不再收集或自动提交意见，意见提交是独立业务操作，不属于通过或驳回的调用流程，后端接入后负责状态校验与流转。SDK 不伪造任务状态，也不把意见提交等同于审核通过。

纯 API 在统一 `api.ts` 中维护：`approveScenarioQualityApi`、`rejectScenarioQualityApi`；客户端映射为 `client.api.approveQuality`、`client.api.rejectQuality`，同名客户端方法直接转交参数。当前仅打印用途和入参，返回“未调用 API”，不发送真实审核请求、不推断 qualityTaskId。参数由调用方提供，Demo 仅携带当前任务、样本和模式上下文，不将标注任务 ID 冒充质检任务 ID。

Demo 在已加载地址的 mode 为 quality 时允许点击“通过质检”“驳回质检”，其他模式提示先加载质检模式；两操作共享忙状态以避免重复或冲突点击，异常显示失败并恢复按钮。打开质检面板用于编辑意见，与最终审核分开。验收：两个方法均不调用 collectData，显式补充任务字段后将单次参数合并传给对应 API；纯 API 打印不同用途 quality-approve / quality-reject；占位调用不显示审核已通过或已驳回，不修改本地任务状态。

```js
// 仅确认最终审核决定，不调用 submitQuality。
// 当前占位返回不代表持久化成功，真实接入后应确认意见已保存。
await client.approveQuality();
// 或由业务选择驳回，两种最终决定不要连续调用：
// await client.rejectQuality();
```

### 接入示例完整性

Demo 和接入通讯文档必须完整展示 ScenarioMessageClient 的全部构造选项：log、context.theme、context.locale、onAnnotationsRemove、onAnnotationActive、onMessage。说明各字段默认值、回调参数、触发时机及业务适配职责，不把业务处理函数当作 SDK 内置方法。Demo 注释必须列出 Vite 源码导入、发布版 ES 模块导入和 IIFE script 引入方式，明确三者择一；普通浏览器示例不得直接执行 process.env 表达式，构建项目建议 log: process.env.NODE_ENV === "development"。示例应说明监听生命周期、同源部署、数据收集与纯 API 的区别、错误处理及占位 API 不代表持久化成功。静态说明修改通过格式化与 HTML 内脚本语法检查验收，不额外添加源码字符串单元测试。

### 场景任务上下文与审核默认参数

ScenarioMessageClient 构造时从当前场景页面 URL query 读取 taskId、itemId、mode，存于 client.params；未提供的字段不注入，SDK 只识别平台固定路径，不猜测外部场景路径结构。options.params 可显式提供或覆盖初始化值，例如 new ScenarioMessageClient({ params: { taskId, itemId, mode: "quality" } })。单页切换任务时调用方整体替换 client.params，不依赖 SDK 自动监听路由。

通过 approveQuality()、驳回 rejectQuality() 默认发送 client.params 中明确列出的 taskId、itemId、mode；可传对象覆盖指定字段，例如 rejectQuality({ itemId: "another-item" })。合并顺序为任务上下文、调用参数，调用不会修改默认上下文。纯 client.api 审核方法仍只处理明确传入的数据，不隐式读取上下文。submitQuality(overrides?) 继续收集、提交质检意见，不表示最终审核通过或驳回。

Demo 通过连接表单模拟平台跳转，因此成功加载平台 URL 后将该 URL 的任务、样本和模式写入 client.params；审核按钮随后无参调用，避免使用尚未加载的表单值。初始化完整示例也应展示 params 可选覆盖配置；正常平台跳转已带 query 参数时无需再传。

### 公共参数解析与业务参数透传

URL 解析统一由 utils.ts 的 parseScenarioParams(url, overrides) 完成，返回明确的 taskId、itemId、mode 字段，忽略其他 URL 参数；显式配置优先。ScenarioMessageClient 与 PlatformMessageClient 构造时均使用此方法初始化 params。外部场景读取 query；通用平台的 /scenario-iframe/:scenarioType/:taskId/:itemId 路由由同一方法解析路径中的任务和样本，query 中同名值优先；不猜测其他外部路径。

业务接口不自动展开整个 this.params：暂存、标注提交、意见提交先收集，向纯 API 发送 { taskId, itemId, mode, data }，data 为按 iframe 汇总的模板响应；通过与驳回发送 { taskId, itemId, mode }。五个便捷方法均支持可选 overrides，显式透传参数放在最后，可覆盖指定字段（包括 data），且不修改实例上下文。params 中额外字段不会自动提交；如需发送，必须在单次 overrides 中明确提供。client.api 保持纯请求语义，不自动补参或收集。

```js
await client.saveAnnotationDraft({
  itemId: "another-item",
  customOption: true,
});
await client.submitAnnotations();
await client.submitQuality({ taskId: "another-task" });
await client.approveQuality();
await client.rejectQuality({ reason: "需要修改" });
```

此参数包装约定替代前述“将收集数组原样作为整个 API 入参”的描述；模板格式化后的数据仍保持原样，放在 data 字段中。

### Demo 写入隔离

Demo 所有写入演示均走自己的编排，不调用 client.api 或客户端暂存、提交、审核便捷方法。暂存／提交标注由 Demo 显式调用 collectData，补充 taskId、itemId、mode 后 console.log 参数；最终通过／驳回只打印任务参数，不隐式收集意见。即便 SDK 后续接入真实 API，Demo 写入行为仍不发送请求。iframe 内原有查询、鉴权及业务接口不属于此次隔离范围。代码示例区展示正常业务接入的两种调用方式（便捷流程、collectData 后调用纯 API 或自定义请求），与按钮实际执行的 collectData + console 演示区分；代码提示不执行。

### 审核与质检历史代码示例补充

通过／驳回示例不调用 submitQuality 或 api.submitQuality。便捷路线直接确认审核；自定义路线可 collectData("quality-submit") 获取业务所需数据后透传给审核纯 API，收集本身不提交意见。两条路线二选一，收集失败时不继续审核。Demo 按钮仍不执行任何写入 API。

质检历史统一发送 ANNOTATION_ACTIVATE，payload 为 { annotationId?, qcId? }。场景 onAnnotationActive(annotationId, payload) 保留首参兼容现有定位逻辑，第二参提供 qcId。有 annotationId 时复用定位激活；无 annotationId 时清空激活且不跳帧，使用 qc 布局打开弹框，URL 带 qcId 和 mode=view。不增加其他样本级消息类型。

质检历史弹窗示例以此为准：选中非样本级质检消息时，平台通过 post 发送 OPEN_QUALITY_VIEW，payload 携带 qcId 与可选 annotationId。场景初始化的 onMessage 处理该事件，复用提交质检弹框并设置 layoutId=qc、mode=view、qcId。该事件不属于内置标注激活协议，onAnnotationActive 仅负责已有定位／激活职责，不负责打开查看弹框。样本级消息不发送本次新增的打开事件，其处理沿用独立业务逻辑。

## Demo 独立模板与稳定模拟数据

回执与业务校验分层：base 对匹配的最终回执原样 resolve payload，不判断 valid、data 或返回值真假。collectData 汇总时保留对象回执的所有业务字段（含 valid、errors、data），非对象返回值放在 data 中；不参与者仍跳过。submitAnnotations、submitQuality 仅在结果 valid === false 时拒绝并阻止 API 调用，缺少 valid 不视为失败。暂存及自定义收集不自动执行该业务校验。

收集用途 purpose 为调用方与平台自行约定的字符串，不设业务用途白名单。annotation-draft、annotation-submit、quality-submit 仅是 SDK 便捷业务方法使用的预定义约定；collectData 与 registerCollector 均支持自定义用途，未注册的平台仍按不参与处理。

### templates 与 layouts 的职责边界

Demo QcPanel 显式声明 ScenarioLayoutMessageProps 通信属性契约，避免管理器下发的 annotationInfo、taskId、registerMessageHandler 被当作普通 DOM 属性继承。即使当前业务不使用部分属性，多根节点布局也必须正确接收该契约；模板不接收这些通信能力。

templates 是可复用展示层，只负责功能展示、表单校验和数据收集，通过表单模型与业务事件交互；不得读取路由、加载业务初始数据、调用业务接口或注册 iframe 通信收集器。layouts 是具体业务层，负责解析上下文、加载初始数据（Demo 使用稳定 mock）、调用业务 API，以及通过通信管理器提供的能力注册和注销 iframe 消息与收集请求。

Demo QcPanel 根据 mode、qcId 查找历史、处理记录不存在状态，并持有完整 form，负责初始化及覆写已有审核意见。QcForm 使用 `v-model:form` 接收和更新 `{ annotationId: string, opinion: string }`，组件内部同样以 form 模型绑定字段，不再通过 initialData 复制一份独立状态，也不使用 defineExpose 暴露 collectData。只读状态单独传入。

每次用户编辑字段，QcForm 先发出 `update:form` 更新完整模型，再发出 `change(form, changes)`：第一个参数为更新后的完整表单快照，第二个参数为本次变动字段对象，例如 `{ opinion: "新的审核意见" }`。无论父级是否监听，均须发出 change；清空值和校验未通过的输入同样通知。更新使用新对象，不直接修改 props 的嵌套字段；历史初始化、父级覆写和只读状态切换不重复发出编辑 change，避免反馈循环。

QcForm 仍负责必填意见等表单校验；layout 负责协调提交校验、格式化收集参数和通信，不把实时 change 自动上传。编辑模式注册 quality-submit，查看模式不参与收集，卸载时注销。切换历史由 layout 替换 form，并重置校验状态。数据获取以父级持有的 form ref 为准；`<script setup>` 在不使用 defineExpose 时不保证父级组件 ref 可以读取内部 form，不将这种访问作为组件契约。

验收：模板不依赖路由、mock 或通信类型；父级覆写正确回显；每次编辑的完整 form 与变化对象一致，父级数据不会被原地修改；只读及缺失记录状态正常，校验失败阻止提交。该模型契约替代此前 initialData 与公开 collectData 方法的设计。模板导出纯表单校验函数供布局收集时复用，布局通过 validationRequested 控制提交校验提示，不通过组件 ref 获取数据。质检历史模板通过 items 接收记录，仅发出 select，mock 数据由 QcHistoryPanel 提供。

Demo 的标签、对象、属性、质检、质检历史全部从 layouts/demo/templates 显式注册加载，复制当前模板作为隔离起点，后续不依赖公共 templates 或 common 业务布局。保留统一鉴权和通信管理器；Demo 业务不调用真实标签、标注或质检 API。标签配置由 demo/mock.ts 提供，每次加载可重现，非持久化 mock 不冒充后端保存。

宿主 Demo 初始化标注 demo-annotation-1，名称“示例标注”，支持原有增删改选与全量同步。质检表单包含可选标注 ID、必填审核意见；无标注 ID 代表样本级意见，注册 quality-submit 收集与校验，只输出数据不请求接口。mode=view 时只读，qcId 从两条固定历史数据中查找并回显；未知 qcId 展示空状态。

质检历史展示两条可选记录：一条关联 demo-annotation-1，一条无 annotationId 的样本记录。标注记录发送 ANNOTATION_ACTIVATE 定位，同时发送 OPEN_QUALITY_VIEW 打开带 qcId 的查看弹框；样本记录仅发送 OPEN_QUALITY_VIEW，由宿主清空激活、不跳帧并打开同一查看弹框。事件经管理器转发，不在模板直接构造客户端。关闭、切换时清理 iframe；样本记录也必须可打开查看。

验收：demo 独立模板无公共模板导入、无业务 API 请求；一条初始标注可见且自动同步；质检表单可输入与收集，查看模式只读；两条历史均可选中查看，样本记录不会触发跳帧；静态 mock 在刷新后稳定恢复。

Demo 初始数据扩展为两个示例标签，每个标签两个稳定对象，每个对象绑定独立标注 ID，因此宿主共初始化 demo-annotation-1 至 demo-annotation-4。标签一表单为时间（HH:mm:ss）、备注，标签二为尺寸（非负数字）、备注。对象默认属性可编辑，标签切换保持对象和属性数据；初次自动选中第一个对象。所有 mock 每次加载独立生成，不调用真实接口。

Demo 参数布局：scenarioType、taskId、itemId、mode 为整个场景的全局参数，常驻页面顶部；平台 iframe 区只保留 layoutId、生成 URL 和加载按钮。保持原字段 ID、缓存和点击加载才生效的规则；跨区 layoutId 仍通过 form=connection 关联全局表单，变更时更新预览与缓存。全局区允许窄屏换行且不遮挡主体。

Demo 右侧主 iframe 固定 layoutId=label-panel、通信身份 label，移除布局选择及其缓存、校验、事件处理。全局参数仍在顶部配置；质检／历史独立弹框分别使用 qc／qc-history，不影响右侧布局。旧缓存的 layout-id 字段忽略，生成 URL 始终覆盖为 label-panel。

Demo 自动刷新：删除平台 URL 预览和加载按钮。顶部全局参数变更后自动同步 params；输入防抖 300ms 刷新主 iframe，下拉框立即刷新。参数为空时立即清理旧主面板及弹框，提示填写任务、样本，禁止使用旧参数打开质检。有效刷新关闭旧质检／历史窗口；新弹框始终从当前全局参数构建地址，只追加自身 layoutId、查看 mode 与 qcId。缓存恢复后自动加载，无缓存也按当前有效参数初始化。

## Demo 独立属性面板

Demo label-panel 拆为标签对象面板与 property-panel，后者作为 property 身份的独立 iframe 显示在标签面板左侧，使用同一全局任务参数。仅 Demo 布局拆分，其他业务布局不变。标签持有对象属性数据，切换对象或收到 PROPERTY_PANEL_READY 后发送 PROPERTY_OBJECT_SYNC（objectId、attributes、values）；属性面板根据配置绘制并回显，编辑发送 PROPERTY_VALUES_CHANGE（objectId、values），标签按对象 ID 合并，不能按当前选中对象盲写。无对象时发送空选择并清空表单。消息经场景中继，场景不缓存业务 state。

管理器提供 registerMessageHandler 注册业务监听、卸载注销，保持已有 layout 事件映射发送机制。属性面板就绪请求当前对象，标签挂载和选中变化均发送当前快照，覆盖双方加载顺序。标签提交校验保留全部对象，和属性表单共用字段校验函数；遇到错误切换到错误对象并通知属性面板显示错误。属性面板不独立收集，避免重复数据；label 收集结果包含所有已回传属性。Demo 同时创建两个主 iframe，刷新参数、销毁时统一清理。

### Demo iframe 地址展示

属性、标签、质检及质检历史面板的头部展示当前 iframe 的完整 URL（含查询参数）。地址只读、允许选择复制，长地址换行；重新加载及切换质检布局时同步更新，清理旧 iframe 后清空地址。不增加接口请求。验收时检查全局参数和 qcId、mode 等参数与 iframe.src 一致。

### Demo 质检弹窗关闭操作

质检与质检历史共用弹窗底部操作栏，关闭按钮固定在右下角，正文独立占据剩余空间；顶部继续展示 iframe URL。关闭行为及质检意见收集行为保持一致。

属性表单每次字段值变化立即发送 PROPERTY_VALUES_CHANGE，无防抖、不等待失焦或保存；清空值或校验未通过的编辑值也同步给标签面板，由提交收集统一校验。

Demo 任务 ID 和样本 ID 默认均为 1，便于直接体验 mock；恢复缓存时空 ID 回退为 1，用户仍可修改全局参数。

Demo 初始化代码示例的 onMessage 必须包含 OPEN_QUALITY_VIEW：读取 qcId，以 layoutId=qc、mode=view 打开质检查看弹窗；保留已有业务消息处理，复用同一客户端。

### Demo 质检操作与代码联动

场景激活广播按已登记 iframe 分别投递，属性和标签两个目标产生两条发送日志属于正常广播。标签布局必须消费挂载时已存在的标注快照，激活动作可使用载荷中的完整标注列表定位；场景下发导致的选中变化不得回发 ANNOTATION_ACTIVATE，用户在标签面板主动选择或取消时仍通知场景。

提交标注（保存）及收集质检意见的代码示例必须展示错误弹出：便捷方法用 try/catch 捕获 SDK 校验与请求错误；自定义 collectData 路线显式查找 valid === false，优先使用首个 errors.message，失败时抛出并弹出错误，禁止继续调用 API。两条调用路线保持二选一。

打开质检、质检历史弹窗时展示创建 iframe 和显示弹窗的代码；弹窗内收集意见展示 collectData 加 console 的实际 Demo 流程，同时保留正常 API 两种调用示例。关闭操作展示关闭弹窗和销毁 iframe；选择历史消息展示发送 OPEN_QUALITY_VIEW 及初始化 onMessage 处理代码。程序触发的业务操作也须更新示例，不仅依赖按钮点击。

### Demo 面板内部代码占位

所有现有代码示例区（场景代码、开发说明、质检内部代码）右上角提供全屏/还原按钮，使用 position: fixed 铺满视口，再次点击恢复原布局，保留原内容与滚动位置。全屏区域使用当前主题背景并可独立滚动，不调用浏览器原生全屏 API；同一时间只展开一个区域，Escape 优先退出代码全屏，关闭质检弹窗时清理其代码全屏状态。

右侧共用说明区头部使用原生 radio 组切换“开发约定”和“已注册通讯类型”，默认开发约定，每次只展示对应内容并独立滚动。此区域不提供复制按钮；场景及质检代码区的复制功能保持不变。

“开发约定”内追加“已注册通信 type”清单，覆盖 scenario、platform、base 已知内置消息及 Demo messageEvents 业务消息，标明方向、用途及关键 payload。区分 SDK 内置类型与业务约定，不把 API 方法名或 collectData 的 purpose 当作消息 type；post/postToPlatform 支持业务自定义 type。

属性和标签 iframe 共用右侧布局，两者下方提供开发说明区，内容可独立滚动，展示模板/UI 边界、layout 业务编排、messageEvents 与 emit、registerMessageHandler、registerCollector 的注册注销、表单模型及校验、回执业务判断等约定。该区不随场景业务操作切换，不恢复单独的属性、标签或历史代码区；常驻 iframe 保留可用高度。

属性、标签及质检历史 iframe 下方不再提供代码示例模块或复制按钮。仅保留场景主代码区和质检弹窗内部代码区；打开质检历史时隐藏质检内部代码区，打开质检及历史详情查看时恢复。场景主代码区仍保留这些功能的业务接入示例及联动。

### 质检弹窗代码展示位置调整

场景代码区打开质检时只展示创建 iframe 和打开弹窗代码；每次打开质检弹窗，其内部代码区默认重置为关闭弹窗示例。收集质检意见及关闭操作的示例仅更新弹窗内部代码区，不覆盖场景代码区；内部代码区启用复制。收集示例保留 collectData 加 console 和正常 API 两种调用方式。

关闭质检弹窗时直接调用 `qualityDialog.close()`，随后移除对应 iframe 并清空引用；示例与 Demo 实现均不依赖 `close` 事件监听。Escape 关闭沿用同一清理流程。

打开质检及质检历史的代码示例使用完整 URL 模板字符串，以 `${scenarioType}`、`${taskId}`、`${itemId}` 标明业务参数替换位置，直接写出 layoutId、mode、theme、locale 查询参数，不使用 map、join 拆分路径。任务和样本来自 scenarioMessageClient.params，theme、locale 来自 scenarioMessageClient.context。示例不包含 Demo 表单 DOM 读取、mock 场景替换等演示专用逻辑。
