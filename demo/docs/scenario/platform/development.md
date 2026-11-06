# 开发一个面板

平台面板由模板、业务 layout 和通信管理器协作。模板通过 props/事件展示与编辑；layout 负责业务初始化、校验和消息；已有平台页面复用管理器，不重复创建 PlatformMessageClient。

## 1. 准备通用 UI 与业务布局

开发面板是一条完整流程：准备模板 → 编排业务 → 注册布局 → 接通发送与接收 → 提供收集数据 → 检查内置上下文 → 联调与清理。下面按这个顺序说明每一步要完成什么；通信细节在对应菜单展开。

| 层次                   | 开发要素                                                                     | 边界                                                    |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| templates              | 在模板目录维护、导出可复用的 UI 交互组件；定义 props、操作事件、加载与空状态 | 不直接初始化消息客户端，不承担具体场景请求              |
| layout                 | 引入并组合模板，加载业务数据，管理状态与校验，把模板操作转换成对外事件       | 不直接访问同级 iframe；模板嵌套事件需要 layout 显式转发 |
| ScenarioMessageManager | 上层统一注入通信注册能力，并把布局事件映射为消息                             | 无需在 layout 重建客户端；业务数据由 layout 自己维护    |

先确认面板需要展示哪些数据、允许哪些操作、如何校验，以及哪些 UI 可以复用。随后在 layout 中维护业务状态，通过 props 传给模板，通过模板 emit 接回用户操作。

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
    // label-ready 是 emit 事件名，LABEL_PANEL_READY 是双方自定义的消息 type。
    // target=scenario 交场景业务处理；若为 property，则经场景中继到属性面板。
    "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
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

## 3. 规划发出与接收的事件

先约定消息 type、载荷与最终目标。layout 将需要发出的事件写入 messageEvents，再通过 emit 触发；接收外部消息时订阅 registerMessageHandler，校验 source、type 和业务字段后更新状态。目标为其他面板时，由场景 SDK 中继。

详细代码见[发出业务事件](./ready.md)与[接收外部事件](./receiving.md)。就绪事件是业务约定，应在数据与订阅准备完成后发送，不将 mounted 或 iframe load 当作业务就绪。

## 4. 提供数据收集与校验

明确面板参与哪些 purpose，例如暂存、提交或质检。通过 registerCollector 提供业务快照和校验结果；握手与结果发送由管理器及底层 SDK 完成。未参与的用途不注册，不返回虚假的成功数据。详见[数据收集与握手](./collection.md)。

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
  if (message.type !== "ANNOTATIONS_SYNC") return;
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
