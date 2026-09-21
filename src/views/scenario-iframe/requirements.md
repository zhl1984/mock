# 场景标注 iframe 需求

## 功能目标

场景标注 iframe 为外部标注场景提供标签、对象、属性和质检等通用业务面板。通用平台负责业务数据和持久化；场景工作台负责查看器、绘制器、平台 iframe 容器以及跨 iframe 消息中继。

## 数据职责

通用平台是标注数据唯一持久化来源，负责任务相关数据查询、对象属性编辑、质检、保存和提交。场景工作台只维护绘制过程的临时状态，不独立保存业务标注结果。

场景完成一次新增标注后发送 `ANNOTATION_ADD`，载荷至少包含 `annotationId`、`annotationName` 和 `annotation`。场景发生批量操作或需要恢复一致性时发送 `ANNOTATIONS_SYNC`，载荷为完整场景标注快照。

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
    label-panel.vue   # 医疗标签面板的模板组合和消息编排
    qc.vue
    qc-history.vue
    index.ts           # health 下 layoutId 到布局组件的注册
  road/
    road-2d.vue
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

所有布局调用后端能力时统一使用 `layouts/api.ts`。该文件只组合现有 `src/api` 的公开函数：标签和任务标签配置来自 `annotation-task`，标签定义属性来自 `label`，任务详情作为当前标注数据入口，质检列表和提交分别来自 `annotation-task` 的质检记录与提交接口。当前项目尚无保存标注、提交标注底层 API，不能在 facade 中猜测接口路径；待底层 API 补齐后再加入统一封装。

通用模板只暴露明确的 props 与业务事件，不依赖场景、iframe 或 `postMessage`。Vue 自定义事件不会自动冒泡：嵌套模板必须在其父模板中显式监听后再 `emit` 给上层。例如 `object-form` 发出 `select-object`，嵌套它的 `label-form` 监听并继续发出同名事件，最终由场景布局组件接收。

`platformType` 标识当前 iframe 在场景中的业务身份，例如 `label`、`qc` 或 `qc-history`；它用于创建 `PlatformMessageClient`，不得从模板组件或 URL 临时推断。

`index.vue` 使用 `ScenarioMessageManager` 包裹动态布局组件。管理器封装 `PlatformMessageClient`，并通过 scoped slot 向 `index.vue` 提供两类受控数据：事件监听器和入站状态；`index.vue` 再将它们作为 `v-on`、`v-bind` 绑定到具体布局组件。具体布局和模板按自身业务 `emit` 事件，嵌套模板仍由父组件显式转发。`ScenarioMessageClient` 只属于顶级场景工作台侧；布局和模板不得直接调用任一消息客户端或访问其他 iframe。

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

场景维护统一的 `{ theme, locale }` 上下文，其中 `theme` 为 `light` 或 `dark`，`locale` 为语言标识。场景使用 `setContext()`、`setTheme()` 或 `setLocale()` 更新上下文，并通过 `SCENARIO_CONTEXT` 广播给全部已登记平台 iframe；新创建 iframe 后也必须立即收到当前上下文。

平台 iframe 不读取场景的 DOM、Pinia 或本地主题状态。`PlatformMessageClient` 收到 `SCENARIO_CONTEXT` 后调用 `onContextChange(context)`，由 `ScenarioMessageManager` 统一应用主题 class、组件主题令牌和 i18n locale。

### ScenarioMessageManager 当前实现约束

`ScenarioMessageManager` 收到 `SCENARIO_CONTEXT` 后直接处理运行时全局环境，不再通过 `messageProps.context` 向 layout 透传。管理器会移除根节点已有的 `theme-light`、`theme-dark` class 后应用当前主题，并将 locale 写入全局 `i18n.global.locale`。

主题或语言缺失、非法时分别回退为 `light` 和 `zh-CN`。这次处理只改变当前 iframe 运行时状态，不调用主题 Store 的持久化 action，也不写入 localStorage、Cookie 或其他持久化介质；场景与平台的完整主题/i18n 联动待后续协议完善。

主题 Store 保留 `setThemeMode(mode)` 的用户偏好持久化行为，并额外提供 `setRuntimeThemeMode(mode)` 供 iframe 上下文临时切换。国际化模块提供 `setLocale(locale)` 统一处理运行时语言和非法语言回退。

## 消息协议与安全

所有消息使用：

```ts
{
  channel: "scenario-annotation",
  protocolVersion: "1.0",
  source: "scenario" | "platform" | "label" | "object" | "property" | "qc" | "qc-history",
  target: "scenario" | "platform" | "label" | "object" | "property" | "qc" | "qc-history",
  type: string,
  receiptId?: string,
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

`post(type, payload, options)` 是底层统一发送方法：

- 未提供 `receiptId` 时为单向消息，返回 `undefined`。
- 提供 `receiptId` 时通过 `MessageReceiptManager` 创建 Promise。

`request(type, payload, options)` 自动生成 `<type>-<random>` 格式的 `receiptId` 并调用 `post`。场景广播请求由 `post` 根据实际已登记接收方数量自动等待多个同一 `receiptId` 的回执，调用方不传接收方数量；单目标平台请求默认等待一个回执。

回执管理器按 `receiptId` 累计响应，收齐预期接收方后才 resolve。广播请求 resolve 为响应数组，单目标请求 resolve 为单个 payload。消息超时、客户端销毁或没有匹配的目标 iframe 时必须 reject。

`ScenarioMessageClient` 和 `PlatformMessageClient` 继承 `BaseMessageClient`。基类统一维护浏览器消息监听生命周期、回执 ID 生成、回执等待、回执消费和销毁清理；子类只实现不同的消息发送目标、接收来源安全校验和业务消息分发。场景子类创建回执时以实际匹配 iframe 数量作为预期响应数，平台子类保持单窗口单回执。

## 数据收集与保存提交

场景对所有平台 iframe 广播收集消息。参与收集的 iframe 返回：

```ts
{
  collect: true,
  valid: boolean,
  data?: object,
  errors?: Array<{ field?: string; message: string }>
}
```

纯查看或不参与收集的 iframe 返回 `{ collect: false }`。

- 保存：收集当前数据，不要求业务校验通过。
- 提交：各参与 iframe 自行校验并展示错误；任一 `valid: false` 时场景不得提交；全部通过后组合场景标注、标签、对象属性和质检数据。

## 状态、接口与验收

### 标签面板统一状态

健康场景的 `label-panel` 是标注数据的统一状态容器，向场景同步以下完整结构：

```ts
{
  labels: { active: number | null, list: Array<{ id: number; label: string }> },
  objects: { active: string | number | null, list: Array<{ id: string | number; label: string; annotations: string[]; form: object; labelKey: number }> },
  annotations: object[]
}
```

模板组件仅使用按钮展示和抛出 `list-change`、`active-change`、`change` 事件；`label-panel` 负责标签切换刷新对象、对象激活刷新属性、将属性合并回对象，并通过统一的 `state-change` 消息同步完整状态。保存或提交不再通过 `collect_request` 跨 iframe 收集。

属性模板复用全局 `DynamicFormPanel`。`label-panel` 保存 `getScenarioLabelListApi` 返回的完整标签配置，并将当前标签的 `attributes` 及当前对象的 `form` 透传给属性模板；属性模板只负责把属性配置转换为动态表单 schema，并上报字段变化。

页面必须处理加载中、空数据、参数无效、布局不存在、配置加载失败、通信来源不可信、协议不兼容、收集超时、校验失败、保存失败、提交失败和权限失效。无有效上下文时不得保存或提交。

所有后端请求托管在 `src/api/`，页面、模板和消息客户端不得直接使用 Axios 或 `http`。至少验收：参数/布局空状态正确、布局可按需懒加载并渲染、消息可广播和定向中继、未登记窗口消息被丢弃、多 iframe 回执不会提前完成、保存不强制校验、提交会阻止校验失败数据。
