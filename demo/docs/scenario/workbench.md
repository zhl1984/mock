# 跨场景接入测试工作台

具身对象标签工具点击不再受播放时间或激活片段限制；场景收到 `PLATFORM_ANNOTATION_TOOL_CLICK { labelId, tool }` 后校验时间与片段归属，再决定是否启用绘图工具。联调应覆盖无激活片段、无时间及时间越界时仍能收到事件的情况。

初始化由标注对象面板查询 FRAME，并向场景同步一次完整列表用于绘制。日常增删改发送 `{ action, annotation }`，annotation 为 `{ annotationId, annotation }`，删除只需 `{ annotationId }`。帧和时间放在绘图数据的 `labelAttributes._meta`；面板按 ID 更新对应记录，无需场景全量对账。

操作片段面板的列表 ID 最宽 64px，超长显示省略号；鼠标悬停通过原生 title 查看完整 ID。

查看器分为片段、时间、标注三个 Tab：片段支持新增、激活和修改标签 ID、起止时间，通过 `SCENARIO_STATE_CHANGE` 同步完整概要；时间提供非负秒数输入与同步按钮，通过 `SCENARIO_CURRENT_TIME` 定向同步属性面板，独立于活动计时；标注保留现有列表操作。质检、只读模式禁止修改片段，但允许激活查看。

## 适用场景与入口

场景开发者只需按 `embodied/scenario.js` 的五步阅读：初始化 SDK、创建四个 iframe、片段与时间交互、标注 CRUD、暂存与提交。`createScenarioFrames` 只接收四个容器，使用 SDK 已解析参数连续创建所有面板，不接收测试节点或外部 src。消息分支各调用一个对应业务处理，无通用 onMessage 转交。属性中继与收集回执由 SDK 处理。

平台侧开发者通过此基座加载真实面板，在调试面板时逐步补充查看器操作和回显；场景侧阅读 `embodied/scenario.js` 了解通信接线。Demo 仅维护配置说明和链接，不嵌入另一套工作台。

[打开主项目具身智能测试工作台](http://localhost:3000/scenario-iframe-test/embodied)

先启动主项目并登录，再填写真实 taskId、itemId。部署环境请替换上面的平台域名，保留 `/scenario-iframe-test/embodied` 路径；也可通过 query 直接提供任务和样本。页面不绕过登录，不编造业务 ID。

## 区域配置

配置位于 `src/views/scenario-iframe/test/embodied/config.ts`，使用 header、viewer、panels 三个区域。Header 和 Viewer 支持通用组件、插槽及场景封装；真实业务面板必须通过 SDK createIframe 创建，不直接 import 布局组件。

```ts
const panel = {
  id: "property",
  layoutId: "action-property-panel",
  platformType: "actionProperties",
  width: 328,
  createBy: { type: "button", labelKey: "scenarioWorkbench.property" },
};
```

`createBy: "init"` 随页面创建；按钮配置由宿主派生为 Header 按钮。关闭通过 SDK removeIframe 注销，重开按原配置顺序排列，同一节点只登记一个实例。默认展示四个具身智能面板。

Viewer 占剩余宽度，右侧面板以 px 固定宽度排列，空间不足时内部横向滚动。query 仅补充面板专属参数，不能覆盖 taskId、itemId、layoutId、mode、语言和主题。节点 id 是布局身份，platformType 用于 SDK 登记身份，不提供精确 iframe 定向能力。

## 初始化与消息闭环

点击标注对象卡片的帧号发送 `PLATFORM_FRAME_LOCATE { frameId }`，scenario.js 显式交给 `handlers.onFrameLocate`。场景实现对应播放器跳帧；测试 Viewer 在视频元信息就绪时换算并同步当前位置。此操作只定位，不修改标注，只读模式也可用。

### 视频元信息与帧模式

场景在操作片段、动作属性面板 READY 后调用 `onVideoMetadata({ duration, totalFrameCount, avgFps })`，发送 `SCENARIO_VIDEO_METADATA`。duration 为总秒数，totalFrameCount 为总帧数，avgFps 使用场景归一后的帧率；例如场景以总帧数除时长后就近吸附到 24、25、30、50、60，平台直接复用这个结果。动作属性 READY 通过操作片段转达给场景，场景补发元信息；视频信息异步就绪时也需要主动发送。

当前位置必须调用 `onTimeChange({ type: "time" | "fps", time, fps })`，明确 type 后广播给面板；fps 仅指当前帧序号。1 基帧号为 `round(time * avgFps) + 1`，钳制到 `[1, totalFrameCount]`；反向时间为 `(frame - 1) / avgFps`，不超过视频时长。接入示例不再接受纯数字参数；面板仅为旧消息保留 `{ time }` 秒模式兼容。

帧模式展示开始帧、结束帧，开始帧只读，结束帧仅支持视频范围内的正整数且晚于开始帧，列表显示如 `1-5 f`。元信息未就绪禁止帧编辑与定位。模式切换仅影响展示和输入，片段状态、中继及保存的 startSeconds/endSeconds 始终为秒；换算保持精度。时间模式有视频信息时也校验时长边界。切换样本清除元信息。

测试 Viewer 的时间 Tab 提供视频总时长、总帧数、归一帧率输入及同步按钮，填写真实媒体信息后选择时间或帧模式并同步位置；计时仍独立。

具身智能四个面板不再接收 `SCENARIO_DATA_INIT`，场景也不再查询并广播初始标注。持有数据的面板自行查询：

| 面板     | 初始化查询                                       | 向场景同步                                               |
| -------- | ------------------------------------------------ | -------------------------------------------------------- |
| 标注对象 | queryAnnotations，FRAME，frameIds: [] 查询全部帧 | PLATFORM_STATE_CHANGE `{ annotations }`                  |
| 操作片段 | queryAnnotations，SEGMENT                        | PLATFORM_STATE_CHANGE `{ segmentId: null, segmentList }` |
| 动作属性 | 沿用片段面板中继，不重复查询                     | 不单独初始化场景状态                                     |
| 全局标签 | queryAnnotations，GLOBAL                         | 不发状态；收集时返回 GLOBAL                              |

对象与片段在查询、转换完成后各发送自己的完整状态，场景按字段合并，不能因接收到片段就清空标注。空结果也发送空集合；失败不发布初始化成功状态，不把失败伪装为空数据。切换样本、卸载时隔离迟到响应。FRAME 条目转换成 `{ annotationId: String(id), annotation }`，annotation 保留原始对象并补充 `labelAttributes._meta.frameId`；时间沿用历史元信息，不推测帧率。SEGMENT 从 TIME_INTERVAL 的 startSeconds、endSeconds、confirmationStatus 转换成片段概要。

```js
// SDK onMessage 回调内：交给自己的 Viewer 或状态仓库。
if (message.type === "PLATFORM_STATE_CHANGE") {
  const state = message.payload;
  if (state.annotations) {
    // 更新场景的完整标注列表。
  }
  if (state.segmentList) {
    // 更新片段列表；按原协议回传 SCENARIO_STATE_CHANGE 确认。
    onSegmentAction(state);
  }
}
```

测试 Viewer 使用 CommonViewer 展示标准标注列表，接收 annotations 后更新列表，片段状态回传给平台。后打开对象面板时补发已缓存的片段状态；平台接收场景回传不再次发送相同 state，避免循环。

| 消息                           | 作用                                         |
| ------------------------------ | -------------------------------------------- |
| PLATFORM_ANNOTATION_TOOL_CLICK | 场景启动自己的绘制工具                       |
| PLATFORM_ANNOTATION_SYNC       | 场景更新名称等回显                           |
| ANNOTATION_REMOVE              | SDK 回调请求场景删除标注                     |
| ANNOTATIONS_SYNC               | 场景发送绘制变更，沿用现有对象面板支持的载荷 |
| SCENARIO_STATE_CHANGE          | 场景回传当前片段及完整片段列表               |
| SCENARIO_CURRENT_TIME          | 场景推送播放秒数                             |
| PLATFORM_PROPERTY_FORM_SYNC    | 片段和属性面板通过 SDK 中继同步表单          |
| PLATFORM_PROPERTY_DELETE       | 属性面板请求片段面板删除当前项               |

## 场景代码与 SDK 边界

### 首要维护规则

`scenario.js` 是测试路由的核心产物：平台开发者通过它调度真实面板、验证业务连续性，场景开发者只读此文件即可理解接入流程。测试布局与适配器应围绕示例调整，不能让场景接入依赖测试框架。仓库维护规则见 `src/views/scenario-iframe/test/requirements.md` 的“首要实现规则”。

维护时固定按五步组织：初始化 SDK 与显式消息分支、四个容器创建全部面板、片段与时间交互、标注 CRUD、暂存与提交。每个入站分支只调用对应业务 handler，无 default 和通用 onMessage 转发；SDK 内部中继与收集回执不作为场景业务。地址、身份和通信入口集中声明，客户端保持私有。

示例不接管场景状态仓库、绘制实现、payload 校验或编辑条件。计时只展示核心调用和 destroy 的清理责任。新增通信行为必须让读者在此文件看见何时接收、如何处理或发送，并同步测试调用方与消息文档；测试代码不得加入 SDK 发布包。

`scenario.js` 私有维护 MessageHandler，不返回实例；客户端创建、面板地址、消息收发及保存提交均在此文件完成。`workbench.ts` 只是测试布局的挂载适配，场景开发者无需阅读。

`onCreateActionSegment(state)`、`onUpdateActionSegment(state)`、`onSegmentAction(state)` 同步当前片段和完整概要；`onTimeChange({ type, time, fps })` 同步展示模式与播放位置。标注三个增删改函数发送单条 annotation；初始化数据由面板查询并一次性同步给场景绘制。

```js
initScenarioMessageHandler(
  { onStateChange: drawScene, onAnnotationToolClick: startDrawing },
  { taskId, itemId, mode },
);
createScenarioFrames(
  annotationContainer,
  actionContainer,
  propertyContainer,
  globalContainer,
);
// 场景处理新增、修改、激活后调用对应方法，state 包含 segmentId 和 segmentList。
// 平台返回的 segmentList 固定包含 labelName，场景应保留并回传该名称。
onCreateActionSegment(state);
onUpdateActionSegment(state);
onSegmentAction(state);
onTimeChange({ type: "time", time: 1.25, fps: 31 });
// 场景真实业务操作；测试 Header 使用 collectOnly:true，不发写入请求。
await onSave();
await onSubmit();
// 切换样本或退出时清理。
destroyScenario();
```

`startScenarioTracking(taskId, itemId, tick)` 直接调用 startActivityTracking，并返回 destroy。建议在切换样本或销毁页面时调用一次；开关、参数校验和销毁句柄由测试 Viewer 自行管理。所有测试代码只随主项目路由加载，不进入 SDK IIFE 或 ESM 发布包。

## 收集与真实调用边界

通用暂存仅 collectData(annotation-draft)，提交仅 collectData(annotation-submit) 并校验。必需参与者为对象、片段和全局标签；属性由片段统一收集。未加载成功、面板缺席、无回执、超时或业务校验失败均不能提示成功。输出 FRAME、SEGMENT、GLOBAL 供开发者核对。

具身智能未配置质检收集能力时明确提示不可用。通用四个进度操作不调用保存、提交或审核接口；这不限制真实业务面板内部行为或自定义 Header。

计时默认关闭，开启后真实上报 ENTER、周期 TICK 和结束 LEAVE，关闭也可能产生结束请求。该时间与片段播放秒数无关。

## 联调顺序

1. 携真实任务和样本登录打开工作台，确认三个数据面板各查询自己的分区，属性不重复查询。
2. 核对对象、片段初始化后各发送一次完整 state，全局标签不发送 state，场景不发送 SCENARIO_DATA_INIT。
3. 核对历史名称、帧、时间、片段区间和动态属性；切换样本确认旧响应不覆盖新样本。
4. 标注列表增删改、片段切换和属性编辑按各自协议联调。已有对象名称/标签的跨侧编辑归属仍暂缓调整，不宣称完全一致。
5. 收集核对所有分区，确认通用按钮没有保存、提交、审核请求；开启计时另行核对真实心跳及退出清理。

## 登录失效（TO_LOGIN）

让面板业务请求返回 HTTP 401，确认只有 top 跳转，请求仍 reject。通过场景创建的平台 iframe 验证；错误 origin、身份和非后代窗口应无效。分别验证 IIFE、ESM、管理员登录与非根部署。

也可在面板控制台执行（source 必须匹配该窗口身份，未设置时用 platform）：

```js
window.top.postMessage(
  {
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    type: "TO_LOGIN",
    target: "scenario",
    source: "label",
  },
  window.location.origin,
);
```

顶层须创建 ScenarioMessageClient，使用现有消息监听处理。完整规则见[登录失效](./context.md#登录失效to_login)。
