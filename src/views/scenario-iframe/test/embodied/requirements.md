# 具身智能测试查看器接入

## 目标与使用场景

供平台开发者调试真实面板，场景开发者从 scenario.js 直接阅读每种通信事件。测试代码不进入 SDK 发布包，不定义 runtime、snapshot 或场景状态仓库，不增加依赖。

## 首要维护约束

遵循[测试工作台首要实现规则](../requirements.md#首要实现规则以场景接入示例为核心)：scenario.js 是面向场景开发者的完整接入示例，测试基座围绕它适配。新增消息、面板或业务入口必须在该文件按接入步骤明确展示，不能隐藏在 Viewer、config 或 workbench 中。验收以“只读此文件即可理解接入责任与完整流程”为准，而不只是测试页面能够运行。

## 布局与展示

Viewer 提供片段、时间、标注三个 Tab。片段展示历史列表，允许新增、激活和修改标签 ID、起止秒数，修改重置为待确认；新增使用独立字符串 ID。标注/返修允许编辑，其他模式只允许激活查看。片段操作发送完整 segmentList 与 segmentId，保留其他片段。时间 Tab 提供非负秒数输入及同步按钮，通过 SCENARIO_CURRENT_TIME 同步属性面板，与活动计时独立。标注 Tab 保留现有 CommonViewer。

config.ts 声明四个面板和 EmbodiedViewer，组件与场景目录平级。Viewer 复用 CommonViewer 的标准列表、搜索、增删改及选择，保留插槽供后续场景功能扩展。对象列表、选中及消息类型回显只属于 Viewer 的本地业务实现。

## 初始化与状态

时间 Tab 提供视频 duration、totalFrameCount、avgFps 输入与同步按钮，不默认伪造视频信息。场景在面板 READY 及视频信息可用时经 onVideoMetadata 发送 SCENARIO_VIDEO_METADATA，再经 onTimeChange 同步 `{ type: time|fps, time, fps }`；fps 是当前 1 基帧号。片段及保存仍以秒为准，帧模式换算、边界和只读规则遵循正式面板需求。

- 对象面板自主查询 FRAME（frameIds: [] 查询全部帧），发送 PLATFORM_STATE_CHANGE `{ annotations: FRAME数组 }`。Viewer 展开每帧 objects，以 String(对象 id) 为身份；帧号读取对象 frameId，缺失时用所在分组 frameId，时间读取 classAttributes.frontObject.time。完整对象独立保存，保证编辑不丢绘制和其他业务字段；空数组清空对象，非法结构不覆盖既有状态。
- 片段面板自主查询 SEGMENT，转换为 { segmentId: null, segmentList } 并发送 PLATFORM_STATE_CHANGE。属性面板继续通过片段中继获取表单，不重复查询。
- 全局标签自主查询 GLOBAL，初始化不向场景发送 state，仅在收集时返回 GLOBAL。
- 场景不再导出或调用 initData，不发送 SCENARIO_DATA_INIT；Viewer 按 annotations、segmentList 分区更新，不因收到一个分区清空另一个。
- 片段状态由场景回传 SCENARIO_STATE_CHANGE 确认，后打开对象面板时补发已有片段；平台处理场景回传不重复发送相同 state。
- 查询失败不发布初始化成功、不允许有效收集，旧样本响应不覆盖新样本。不存在用空模拟结果替代失败请求的逻辑。

## 通信入口

onTimeChange 必须接收完整 `{ type: "time" | "fps", time, fps }`，由 type 明确决定面板展示单位，不接受纯数字参数。fps 为当前 1 基帧号；接入示例直接发送该对象，不推测展示模式。

scenario.js 按场景接入顺序展示五步：初始化 SDK；传入四个容器连续创建全部 iframe；片段新增/修改/激活及播放时间同步；标注增删改；暂存和提交。场景开发者只需阅读此文件，不依赖测试布局配置。createScenarioFrames 从 MessageHandler.params 读取 SDK 解析后的任务、样本、模式，地址和身份在文件中明确声明。重复调用复用窗口，关闭后只重建缺失窗口。

initScenarioMessageHandler 不返回客户端。onMessage 每个具身智能业务分支只调用对应 handlers 方法，无 default、无 handlers.onMessage。属性中继、收集回执由 SDK 处理，不列为场景业务。workbench.ts 仅适配测试容器分批挂载及 Header，只引用此文件的导出方法，不接触 SDK 实例。

初始化面板向场景同步一次完整 FRAME 数组用于绘制；后续 onAddAnnotation、onUpdateAnnotation、onRemoveAnnotation 直接发送单个对象作为 annotation，新增/修改带 id，删除只需 `{ id }`。labelAttributes 只保留属性，不生成旧 \_meta；修改时间写入 frontObject.time，帧号写顶层 frameId，其他字段原样保留。onCreateActionSegment、onUpdateActionSegment、onSegmentAction 发送当前片段及完整概要；onTimeChange 同步播放秒数。

测试列表新增对象也须提供完整单层对象：generationType=MANUAL、source=HUMAN、reviewAction=ADD、originObjectId=null、trackId=null，classAttributes.modelObject=null。没有真实绘制数据时，测试 Viewer 使用空 RECTANGLE 几何（points=[]）、frameIndex=0 作为列表新增的占位结构，不伪造截图坐标；真实场景使用自身绘图结果。编辑已有对象保留原字段和几何。回归验证须覆盖 Viewer 实际触发 upsert 后的消息，不能只测试转换方法。

onSave、onSubmit 默认分别调用 SDK 真实暂存与提交，场景按业务使用。测试 Header 显式传 collectOnly:true，分别只收集 annotation-draft、annotation-submit，保留不写进度接口约定。验收同时验证真实方法调用与只收集分支隔离，不执行真实后端写入。

startScenarioTracking(taskId, itemId, tick) 直接启动真实计时并返回销毁函数。开关、参数检查及句柄由 Viewer 管理，切换样本或销毁页面时调用一次。播放时间与活动统计时间独立。

## 交互规则与调用边界

标注卡片帧号点击经 PLATFORM_FRAME_LOCATE { frameId } 进入 scenario.js 的 onFrameLocate handler。测试 Viewer 依赖已填写的视频信息换算秒数，回显并同步播放位置；真实场景实现播放器跳帧，不改变标注数据或编辑权限。

标注/返修模式可在列表新增、修改、删除，质检和只读禁用修改。本地操作通过对应通信方法发送；平台删除与激活回调只更新回显，不重复发送同一删除消息。已有名称、标签跨侧编辑归属仍按用户要求暂缓。

通用四个进度操作只收集或校验，不执行真实保存、提交或审核；不限制平台面板和自定义组件。数据请求使用既有 API，不增加 mock。

## 验收

验证自主查询分区、标注/片段完整 state、GLOBAL 不发送 state、历史回显与收集、查询失败和切样本隔离、属性中继以及计时清理。执行相关业务测试、类型检查、ESLint、格式和构建检查；真实任务浏览器与 Network 验收单独记录。Git 由用户操作。
