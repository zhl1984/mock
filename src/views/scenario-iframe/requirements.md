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

## 前端布局注册

布局由前端 TypeScript 文件维护，而不是后端 JSON。布局目录结构：

```text
templates/      # 通用模板组件及其懒加载注册表
layouts/        # 各场景布局配置
  index.ts      # 导出 { [scenarioType]: scenarioLayoutCollection }
```

`templates/index.ts` 使用 `defineAsyncComponent` 注册受控组件。布局配置通过 `component` 引用注册组件，不使用运行时字符串动态 import。

全部布局注册表结构：

```ts
{
  [scenarioType]: {
    [layoutId]: {
      scenarioType,
      layoutId,
      className?,
      style?,
      layout: [
        {
          id,
          component,
          className?,
          style?,
          props?,
          slots?: [{ name, component, className?, style?, props? }]
        }
      ]
    }
  }
}
```

`index.vue` 根据 `scenarioType + layoutId` 查找布局并通过动态组件渲染。布局根容器、节点和 slot 容器均可使用 `className` 和 `style` 控制上下布局、比例及局部样式。未知布局和未知组件不得渲染。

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

平台 iframe 不读取场景的 DOM、Pinia 或本地主题状态。`PlatformMessageClient` 收到 `SCENARIO_CONTEXT` 后调用 `onContextChange(context)`，由具体平台应用主题 class、组件主题令牌和 i18n locale。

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

页面必须处理加载中、空数据、参数无效、布局不存在、配置加载失败、通信来源不可信、协议不兼容、收集超时、校验失败、保存失败、提交失败和权限失效。无有效上下文时不得保存或提交。

所有后端请求托管在 `src/api/`，页面、模板和消息客户端不得直接使用 Axios 或 `http`。至少验收：参数/布局空状态正确、布局可按需懒加载并渲染、消息可广播和定向中继、未登记窗口消息被丢弃、多 iframe 回执不会提前完成、保存不强制校验、提交会阻止校验失败数据。
