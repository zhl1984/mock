# 开发一个面板

平台面板由模板、业务 layout 和通信管理器协作。模板负责展示与交互，layout 负责业务状态与校验，管理器负责消息投递。

## 1. 准备通用 UI 与业务布局

开发面板是一条完整流程：准备模板 → 编排业务 → 注册布局 → 接通发送与接收 → 提供收集数据 → 检查内置上下文 → 联调与清理。下面按这个顺序说明每一步要完成什么；通信细节在对应菜单展开。

| 层次                   | 开发要素                                                                     | 边界                                                    |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| templates              | 在模板目录维护、导出可复用的 UI 交互组件；定义 props、操作事件、加载与空状态 | 不直接初始化消息客户端，不承担具体场景请求              |
| layout                 | 引入并组合模板，加载业务数据，管理状态与校验，把模板操作转换成对外事件       | 不直接访问同级 iframe；模板嵌套事件需要 layout 显式转发 |
| ScenarioMessageManager | 上层统一注入通信注册能力，并把布局事件映射为消息                             | 无需在 layout 重建客户端；业务数据由 layout 自己维护    |

先确认面板需要展示哪些数据、允许哪些操作、如何校验，以及哪些 UI 可以复用。随后在 layout 中维护业务状态，通过 props 传给模板，通过模板 emit 接回用户操作。

### 初始化：初次标注与查看已有结果

开发时必须分别考虑“初次标注”和“查看已有结果”两种初始化场景。数据初始化与 URL 的四种操作模式不是同一概念：标注模式也可能需要回显暂存或已有标注，质检模式通常也需要加载已有结果，不能仅凭 mode 推断没有数据。

| 初始化场景   | 数据准备                                                       | 展示与权限                                                            |
| ------------ | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| 初次标注     | 加载标签、属性等配置，确认没有已有结果后初始化空值或配置默认值 | 按 annotation 模式允许编辑；不要把数据尚未返回当作没有标注            |
| 查看已有结果 | 加载配置和当前任务、样本的已有结果，按业务 ID 映射回显         | readonly 模式禁用全部表单且隐藏质检区域，不能用配置默认值代替已有结果 |

编码前必须约定每类数据的来源、加载责任和更新方式，记录到面板需求与消息契约：

- **场景传入**：场景维护数据，通过初始化或同步消息传入。面板先注册监听，再通知场景可以接收初始化数据；场景收到通知后下发或补发当前快照。明确消息载荷、空结果含义及后续更新规则，避免依赖 iframe load 时发送的一次消息。
- **面板自行获取**：根据 taskId、itemId 调用已有业务 API 模块加载配置或结果，明确接口、加载时机与失败处理，不在模板或面板内直接调用 HTTP 实例。
- **混合来源**：可以由面板获取配置、场景传入标注结果，但每类数据必须有明确来源和覆盖顺序，避免重复请求或旧快照覆盖新编辑值。未约定的数据来源不能自行猜测。

配置和结果准备完成后再回显并提供有效业务收集；区分等待数据、有效空结果和加载失败。切换任务或样本时清理旧状态，忽略过期请求和旧样本消息，卸载时注销订阅。查看初始化不得触发保存或以默认值覆盖已有结果。

验收覆盖初次标注默认值、已有结果回显、实际采用的数据来源链路、加载失败、切换样本、消息迟到，以及 annotation / re / qc / readonly 四种模式权限。尚未支持已有结果加载的面板应明确记录限制，不能把空表单视为查看能力已经完成。

## 2. 注册布局

```ts
// 在 layouts/<scenarioType>/index.ts 的布局集合中登记；此处展示单个注册项。
// LabelPanel 是本平台业务组件，需先导入；也可以使用 defineAsyncComponent。
import type { ScenarioLayoutConfig } from "@/views/scenario-iframe/type";
const config: ScenarioLayoutConfig = {
  // 所属场景类型，需要与所属场景注册表一致。
  scenarioType: "demo",
  // 场景内的布局标识，需要与布局集合中的 key 一致。
  layoutId: "label-panel",
  // 当前面板的通信身份，决定发送消息的 source 和可接收的目标。
  platformType: "label",
  // 页面实际渲染的业务 layout，负责组合模板并编排业务。
  component: LabelPanel,
  // layout 的 Vue 事件名映射为出站消息；未登记事件不会自动发送。
  messageEvents: {
    // label-ready 是 emit 事件名，PLATFORM_READY 是双方自定义的消息 type。
    // target=scenario 交场景业务处理；若为 property，则经场景中继到属性面板。
    "label-ready": { type: "PLATFORM_READY", target: "scenario" },
  },
};
// 组件 emit("label-ready", {}) 后由管理器投递；不要直接访问其他 iframe。
```

已有布局汇总在 layouts/index.ts。新增布局需要在所属场景注册表登记，并补齐双方消息契约，不能只改 component。

### 布局参数

| 参数                       | 必填           | 说明                                                                                                |
| -------------------------- | -------------- | --------------------------------------------------------------------------------------------------- |
| scenarioType               | 是             | 所属场景类型，与场景注册表一致，如 demo                                                             |
| layoutId                   | 是             | 当前场景下的布局标识，与布局集合 key 一致                                                           |
| platformType               | 是             | 通信身份：label、object、property、qc、qc-history、modal；不是页面地址或唯一窗口 ID                 |
| component                  | 是             | 渲染的 Vue 业务布局组件，支持异步组件                                                               |
| messageEvents              | 否             | Vue 事件到通信配置的映射，未配置时为空，不自动发送业务事件                                          |
| messageEvents 的 key       | 配置事件时必填 | layout 实际 emit 的事件名，如 label-ready                                                           |
| messageEvents[key].type    | 是             | 出站消息 type，由双方约定，接收端据此分发                                                           |
| messageEvents[key].target  | 否             | 最终目标，默认 scenario；指定 property 等身份时，消息先到场景再由 SDK 中继；platform 为平台广播目标 |
| messageEvents[key].request | 否             | 默认按单向消息发送；true 使用请求与回执流程，接收端必须实现相应协议，不能仅打印日志                 |

## 平台面板地址与参数 {#panel-url}

`src` 可以是同源相对地址或同源完整 URL。平台面板使用以下路由；SDK 也可加载其他同源业务页面，其他页面的参数以该页面自身约定为准。

```text
/scenario-iframe/:scenarioType/:taskId/:itemId?layoutId=布局标识&mode=annotation&theme=light&locale=zh-CN&log=true
```

| 参数         | 位置  | 必填 / 缺省           | 含义与可选值                                                                                                                                                                                                                                                   |
| ------------ | ----- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| scenarioType | 路径  | 必填                  | 业务场景：`demo`、`road`、`health`、`2d`、`embodied`；具体布局须已在该场景注册                                                                                                                                                                                 |
| taskId       | 路径  | 必填                  | 真实任务 ID，用于加载任务配置与业务数据                                                                                                                                                                                                                        |
| itemId       | 路径  | 必填                  | 当前样本 ID；即使布局只展示全局标签，也不能省略此路径段                                                                                                                                                                                                        |
| layoutId     | query | 必填，无自动默认布局  | 该场景已注册的布局标识，例如 `embodied` 的 `global-label-panel`，`2d` 的 `label-panel`、`property-panel`、`qc`；完整列表见[已支持的面板](./panels.md)                                                                                                          |
| mode         | query | 可选，默认 annotation | `annotation` 标注（默认）、`re` 返修、`qc` 质检、`readonly` 只读。标注模式编辑业务表单，质检模式禁用业务表单并填写质检部分，查看模式禁用全部表单且隐藏质检部分；没有质检区域的面板无需新增。历史布局的具体支持范围以各面板契约为准，不依赖缺省模式推断编辑权限 |
| theme        | query | 可选                  | 初始主题：`light`、`dark`、`system`。未传时沿用本地已存主题，无有效存储则为 `light`；后续可通过上下文消息同步 `light` / `dark`                                                                                                                                 |
| locale       | query | 可选，默认 `zh-CN`    | 初始化语言；当前平台只注册 `zh-CN`，不支持的值回退为 `zh-CN`                                                                                                                                                                                                   |
| log          | query | 可选，默认关闭        | 仅字符串 `true` 开启面板消息日志，如 `log=true`                                                                                                                                                                                                                |

`layoutId` 决定实际渲染哪个业务组件，`options.type` 决定 SDK 登记的通信身份，两者不能互相替代。通信身份应与布局声明的 `platformType` 匹配，例如 `embodied/global-label-panel` 对应 `type: "label"`。缺少必要参数或未匹配到布局时，平台显示空状态，不会自动创建业务面板。

### 当前模式规则

通过 URL 的 mode 参数控制编辑权限；未传时默认 annotation。各模式行为如下。

| mode               | 模式 | 业务属性表单                   | 质检表单（如有）                 |
| ------------------ | ---- | ------------------------------ | -------------------------------- |
| annotation（默认） | 标注 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| re                 | 返修 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| qc                 | 质检 | 全部禁用                       | 可填写、选择，不加载历史质检信息 |
| readonly           | 只读 | 全部不可操作                   | 不展示                           |

首次加载、模式切换均应用对应权限；模式切换不得将历史质检信息带入 qc 表单。禁用状态须同时阻止变更回调写入；隐藏区域不保留占位。没有质检区域的面板无需额外新增。验收覆盖默认模式、四种显式模式、切换后的权限与质检显隐，以及 qc 不加载历史质检信息。

平台面板由模板、业务 layout 和通信管理器协作。模板通过 props/事件展示与编辑；layout 负责业务初始化、校验和消息；已有平台页面复用管理器，不重复创建 PlatformMessageClient。

### 构造地址示例

```js
const panelUrl = new URL(
  `/scenario-iframe/embodied/${encodeURIComponent(taskId)}/${encodeURIComponent(itemId)}`,
  window.location.origin,
);
panelUrl.search = new URLSearchParams({
  layoutId: "global-label-panel",
  mode: "annotation", // re：返修可编辑；qc：质检；readonly：全部只读
  theme: "light",
  locale: "zh-CN",
  log: "true",
}).toString();
const iframe = client.createIframe(panelUrl.href, {
  type: "label",
  container: panelContainer,
});
```

业务 ID 和 JSON 参数应通过 URL 编码构造，避免手动拼接导致特殊字符被截断。在 Demo 的[新开发面板验证](./validation.md)中，输入框已固定 `/scenario-iframe/` 前缀，只填写从场景名开始的后缀；这与直接调用 `createIframe` 时传完整 `src` 的方式不同。

## 3. 规划发出与接收的事件

需要回执的布局事件配置 `request: true`。由于 Vue emit 不返回监听器的 Promise，面板可将 `{ resolve, reject }` 作为第二个事件参数，由管理器在既有 request 完成后调用；第一个参数仍为业务载荷，回调仅在本地使用。例：`emit("current-time", undefined, { resolve, reject })`；布局注册 `"current-time": { type: "CURRENT_TIME", target: "scenario", request: true }`。发送、目标选择与超时继续由原有消息链路负责。

先约定消息 type、载荷与最终目标。layout 将需要发出的事件写入 messageEvents，再通过 emit 触发；接收外部消息时订阅 registerMessageHandler，校验 source、type 和业务字段后更新状态。目标为其他面板时，由场景 SDK 中继。

详细代码见[发出业务事件](./ready.md)与[接收外部事件](./receiving.md)。就绪事件是业务约定，应在数据与订阅准备完成后发送，不将 mounted 或 iframe load 当作业务就绪。

### 新面板通用事件建议 {#新面板通用事件规范}

以下命名与职责供新面板按需采用，不是 SDK 内置事件或所有面板必须遵守的协议。采用时双方须显式注册并实现；其他教程和已有面板继续使用各自约定。前缀表示发送方，target 表示接收方。

| 事件                  | 方向 / target                         | 职责                                                             |
| --------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| PLATFORM_READY        | 平台 → scenario                       | 订阅及必要初始化完成，可以接收数据；场景收到后下发或补发当前快照 |
| PLATFORM_FORM_SYNC    | 平台 → 指定平台，如 object / property | 本地有效编辑或切换条目后同步完整表单；接收后不原样回发           |
| SCENARIO_DATA_INIT    | 场景 → 指定平台                       | 首次加载、切样本或重置；完整替换数据，清理旧状态和校验           |
| SCENARIO_STATE_CHANGE | 场景 → platform 或指定平台            | 单向同步 frameId、激活项等业务状态；局部更新，缺省字段保持原值   |

各业务自行定义 payload、校验和显式清空语义，不强制统一表单结构，不给现有协议擅自增加 objectId。区分等待初始化与有效空结果，非法消息不覆盖有效数据，切样本后隔离过期消息。

场景拥有业务状态，平台只消费 SCENARIO_STATE_CHANGE。平台请求改变状态须发送业务操作事件，场景处理后再下发，不能用同名事件反向修改状态。主题和语言继续使用 SCENARIO_CONTEXT。就绪必须在订阅和必要异步初始化完成后发送，不能只以 onMounted 判断。

### object 与 property 联动

下面以片段业务说明采用上述建议后的设计流程，不代表现有片段面板已经迁移事件名称；实际接入以已支持面板的契约为准。

1. 面板先订阅，再发送 PLATFORM_READY，场景协调初始化及补发。
2. 场景向 object 发送 SCENARIO_DATA_INIT，包含完整列表和初始化表单；object 保存各项数据，通过 PLATFORM_FORM_SYNC 向 property 分发当前项。
3. 没有激活项不默认选择，向 property 发送显式空表单；property 就绪后由场景协调 object 补发当前表单。
4. 用户切换片段发送业务操作事件，如 ACTION_SEGMENT_ID_CHANGE；场景确认后以 SCENARIO_STATE_CHANGE 下发激活状态，object 再分发表单。
5. property 有效编辑通过 PLATFORM_FORM_SYNC 更新 object，场景不关心的动态属性仅在平台间同步。取时、删除、片段概要修改继续使用业务专属事件。

接收初始化、状态或表单消息不原样回发；发送操作不代表业务成功。

### 跨面板边界的提示与确认

需要突破 iframe 裁剪的提示、删除确认可使用管理器注入的 [原生 Message 浮层](./message.md)。场景 SDK 负责展示，回调保留在平台，不需要创建额外 iframe。

## 4. 提供数据收集与校验

具身智能的“标注对象”示例按业务对象维护 `annotations` 子标注，绘图快照和本地表单分开保存。时间读取 `classAttributes.frontObject.time`，帧号读取对象顶层 `frameId`，即时消息只更新框旁文案，完整表单在收集时组装为 FRAME。具体接入见[标注对象面板](./panels.md)，该结构只适用于此业务，不要求其他面板采用。

明确面板参与哪些 purpose，例如暂存、提交或质检。通过 registerCollector 提供业务快照和校验结果；握手与结果发送由管理器及底层 SDK 完成。未参与的用途不注册，不返回虚假的成功数据。详见[数据收集与握手](./collection.md)。

### 数据收集用途

以下是 COLLECT_DATA 的 purpose，不是独立消息 type，通过 registerCollector 使用现有握手。

| purpose           | 规则                                                             | 常见参与者                            |
| ----------------- | ---------------------------------------------------------------- | ------------------------------------- |
| annotation-draft  | 允许业务未完成，返回当前草稿；配置未就绪或加载失败仍返回失败     | object；持有全局属性的 label 也可参与 |
| annotation-submit | 校验必填与完成状态，通过后返回结果，不直接保存                   | object、label                         |
| quality-submit    | 校验并返回质检结果；当前正式便捷接口要求每个参与者返回单条 issue | qc                                    |

按数据归属注册，避免 object/property 重复收集同一份表单；自定义结果结构由业务约定，接入正式接口须遵守其契约。详见[数据收集](./collection.md)。

## 5. 接入内置上下文

检查主题、语言和标注同步在新面板中的表现。主题与语言由管理器预处理；标注业务数据仍由 layout 订阅处理。自定义 ready 消息不会被自动执行。详见[内置事件与上下文](./context.md)。

## 6. 联调、清理与验收

通过[已支持的面板](./panels.md)核对现有契约，再使用[平台侧 Demo](./demo.md)观察消息和回执。至少验证用户操作、外部更新、校验失败、未参与收集、切换布局后的注销，以及深浅主题和空状态。

layout 卸载时注销自己的监听与收集器，客户端由上层销毁。下面是通信能力接入骨架，具体业务分别按对应章节补齐。

### 通信能力接入骨架

所有 layout 的上层已由 `src/views/scenario-iframe/messages/ScenarioMessageManager.vue` 统一管理通信。管理器负责初始化 PlatformMessageClient、校验并分发消息、处理主题与语言上下文、转换出站事件和清理客户端。**layout 内无需初始化 PlatformMessageClient，也不直接访问其他 iframe。**

| layout 使用方式              | 作用                                                          |
| ---------------------------- | ------------------------------------------------------------- |
| emit 已登记的事件            | 管理器按 messageEvents 发送消息，并将业务数据转换为可传输快照 |
| props.registerMessageHandler | 订阅已通过客户端校验的业务消息，由 layout 解释和校验 payload  |
| props.registerCollector      | 按 purpose 注册数据收集与业务校验，返回 status、message、data |

```ts
// layout 的 script setup：声明管理器传入的通信属性。
import { onBeforeUnmount } from "vue";
import type { ScenarioLayoutMessageProps } from "@/views/scenario-iframe/type";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{ "label-ready": [payload: Record<string, never>] }>();

// 接收处理器先注册，业务初始化完成后再通知场景，避免漏接初始化数据。
const stopMessages = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario" || message.type !== "SCENARIO_DATA_INIT")
    return;
  console.log("平台收到标注同步", message.payload);
  // 在此校验载荷，并更新 layout 自己维护的业务状态。
});

/** 由业务在数据加载和订阅全部完成后调用，不将 mounted 等同于业务就绪。 */
function notifyReady() {
  emit("label-ready", {});
}

// layout 只注销自己的业务订阅，客户端销毁由上层管理器负责。
onBeforeUnmount(() => stopMessages?.());
```

需要收集数据时，按[数据收集与业务校验](./collection.md)注册 collector，并在卸载时调用返回的注销函数。业务数据加载、字段校验与状态更新仍由 layout 负责，管理器不代替业务实现。
