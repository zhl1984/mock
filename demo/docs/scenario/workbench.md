# 跨场景接入测试工作台

初始化由标注对象面板查询 FRAME，并向场景同步一次完整列表用于绘制。日常增删改发送 `{ action, annotation }`，annotation 为 `{ annotationId, annotation }`，删除只需 `{ annotationId }`。帧和时间放在绘图数据的 `labelAttributes._meta`；面板按 ID 更新对应记录，无需场景全量对账。

操作片段面板的列表 ID 最宽 64px，超长显示省略号；鼠标悬停通过原生 title 查看完整 ID。

查看器分为片段、时间、标注三个 Tab：片段支持新增、激活和修改标签 ID、起止时间，通过 `SCENARIO_STATE_CHANGE` 同步完整概要；时间提供非负秒数输入与同步按钮，通过 `SCENARIO_CURRENT_TIME` 定向同步属性面板，独立于活动计时；标注保留现有列表操作。质检、只读模式禁止修改片段，但允许激活查看。

## 适用场景与入口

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
    onStateChange(state);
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

`scenario.js` 直接导出通信函数，模块内部维护 MessageHandler。`initScenarioMessageHandler(handlers, context)` 创建客户端，config.createClient 将其交给基座复用，iframe 登记、消息监听和收集只使用这一个实例。该文件不维护 runtime、snapshot 或 payload 校验；场景自行决定状态管理和回显。

`onAddAnnotation(annotation)`、`onUpdateAnnotation(annotation)`、`onRemoveAnnotation(annotation)` 保留单对象发送示例；`onStateChange(state)`、`onCurrentTimeChange(time)` 分别同步片段和播放时间。此处不再导出 initData，初始化数据由各面板持有。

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
