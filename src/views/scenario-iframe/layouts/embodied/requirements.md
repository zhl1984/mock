# 具身智能全局标签面板

## 片段通信当前契约

片段 id 与当前 segmentId 统一为 number | string | null，支持前端生成的字符串身份；缺失 id 归一为 null，不生成替代身份，比较保留原类型（1 与 "1" 不相等）。null 表示尚未分配身份或未激活，不用于关联旧属性。

同步阶段接收编辑草稿，时间为空、暂时负数或精度未满足、status=null 不阻断同步；激活 ID 可先于列表条目到达。仅保留读取消息必需的结构保护，业务合法性放在确认与提交，暂存保留草稿。

操作片段与属性面板的空状态均使用 Ant Design Vue Empty 图标和统一文案；在各自可用内容区域水平居中、垂直略偏上，窄屏保留横向内边距。

无激活片段时 object 向 property 发送 PLATFORM_FORM_SYNC payload=null；属性面板展示空状态“暂无操作片段，请新建片段开始标注。”，不展示表单及确认按钮。非 null 的完整表单表示存在激活片段，即使 labelId=null 也正常显示可编辑表单。

ActionForm 增加 labelName: string，空表单为 ""，选择标签时从配置填充，PLATFORM_FORM_SYNC 和收集快照携带；兼容旧消息缺失名称时按空字符串处理，清空 labelId 同时清空名称。场景 state 仍只传概要，不额外同步 labelName，按同一标签保留平台名称。

本节替代下文旧片段事件说明。object 向 scenario 发 PLATFORM_READY；接收 SCENARIO_STATE_CHANGE 完整 { segmentId: number | null, segments: [{ id, labelId, start, end, status }] }。点击条目只发送 PLATFORM_STATE_CHANGE { segmentId }，收到场景确认后再切换。概要更新按 id 合并，保留动态属性，删除移除属性，标签变化清空旧属性；相同回传不重复初始化 property。

property 向 object 发 PLATFORM_READY，object 通过 PLATFORM_FORM_SYNC 补发当前完整表单，无激活项为空表单。property 本地编辑仅发 PLATFORM_FORM_SYNC；object 保存并比较概要，概要变化才发 PLATFORM_STATE_CHANGE { segmentId, segments }，纯属性变化不通知场景，接收不回发。表单不携带片段身份，异步取时通过已有 revision 隔离；不新增延迟发送。CURRENT_TIME 和 ACTION_REMOVE 暂保留原行为，后续单独设计。

object 注册 annotation-draft、annotation-submit，返回 { segments } 完整快照；未收到 state 不收集，提交要求全部 confirmed，property 不重复收集。state 不包含历史动态属性，当前仅支持会话内属性保留，持久化结果恢复协议需后续约定。

## 动作属性面板

- CURRENT_TIME 统一通过布局事件 current-time 及 messageEvents.request=true 发起，复用管理器现有请求链路；第二事件参数携带本地 resolve/reject 回调，回调不进入通信载荷。不另加请求场景的 props 方法。
- 时段帮助提示使用右侧对齐并让箭头指向触发按钮中心，窄面板内不得偏离目标；两个取时按钮均为 32px 正方形图标按钮，不保留文字按钮的横向内边距。
- 时段范围的开始、结束时间视为一个组合表单项，共用一处 FormItem help 提示，展示在两个输入框下方并从整项左侧对齐；两个输入框保留错误状态。动作标签及动态属性各自在对应输入框下方显示提示。
- 布局修正：面板根元素使用 font-base，标题使用 font-md，避免继承 html 的 100px 换算基准字号。内容滚动及内边距由原生 DOM 容器维护，不将布局 class 传给有子内容的 Spin；页头、底部按钮保持固定，仅中间内容滚动。
- 配置与权限分离：标注/返修模式下时间可先填写，不依赖标签配置加载成功。标签选择和完成确认仍等待配置就绪；加载失败提供重试标签配置操作，不绕过接口失败或伪造标签。重试不清空已填写时间和属性；任务/样本切换才清空。
- 入口：embodied/action-property-panel，通信身份 property。固定展示标题、时段范围、操作内容及动作标签；初始标题“未操作片段”，标签未选且不展示属性。选中后标题为标签名称，状态 pending 为待确认，confirmed 为已确认。四种模式沿用当前规则，无质检表单。
- 数据：面板自行调用 getLabelConfig(taskId)，暂展示 labels 与 globalLabels 全部返回标签，按 labelId 去重，不做 ACTION_SEGMENT 过滤；后端尚未支持该筛选。片段数据由 object 传入，不查询或保存业务结果。
- 初始化：先订阅再发送 ACTION_PROPERTY_FORM_READY 给 object。完整同步 ACTION_PROPERTY_FORM_SYNC 为 { labelId, start, end, status, values }。外部同步只回显不回发；ACTION_SEGMENT_CHANGE 接收时间、标签及状态，按接收顺序更新，不再进行片段身份匹配。
- 时间：非负数，至多三位小数，步进 0.1 秒，不四舍五入。失焦时若两项均有值则要求 end > start；确认时两项必填。准星向 scenario 请求 CURRENT_TIME，无载荷，回执 { time }；原样填入合法值，过期或非法回执不写入。帮助文案为“按可观察的动作过程划分片段，核对起点与终点；相邻片段避免重叠和无意义空白。”
- 通信：合法时间变化、标签选择及状态变化发送 ACTION_SEGMENT_CHANGE { labelId, start, end, status } 给 scenario，无需回执；属性变更发送完整 ACTION_PROPERTY_FORM_SYNC 给 object。标签切换清空全部属性，不应用默认值；编辑已确认内容时改为 pending 并同步状态。
- 确认：校验时间、动作标签及动态属性全部规则，通过后 confirmed，按钮由“确认完成片段”变为信息样式“已完成片段”。校验失败不得改变状态。
- 删除：二次确认后向 scenario 发送 ACTION_REMOVE { labelId }，立即重置全部表单及状态，等待新的完整初始化；取消无变化。
- 状态：处理配置加载、空配置、失败、切任务/样本及卸载；丢弃过期取时回执，业务同步消息按接收顺序应用，注销监听。只读/质检模式禁用全部操作及变更回调。Demo 同步契约及联调示例。
- 验收：初始空态、配置全量展示、四种模式、时间精度/顺序/失焦、当前时间回执、属性必填、标签重置、确认后编辑回退、删除取消/确认、外部同步不循环、迟到回执隔离。

## 当前模式规则

统一使用以下四种模式，未传 mode 时默认 annotation。本规则替代旧的 quality / view 模式约定；旧名称不作为新协议可选值。本文历史记录中与本规则冲突的模式描述以本节为准；本次为需求与文档调整，不代表运行时代码已经完成迁移。

| mode               | 模式 | 业务属性表单                   | 质检表单（如有）                 |
| ------------------ | ---- | ------------------------------ | -------------------------------- |
| annotation（默认） | 标注 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| re                 | 返修 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| qc                 | 质检 | 全部禁用                       | 可填写、选择，不加载历史质检信息 |
| readonly           | 只读 | 全部不可操作                   | 不展示                           |

首次加载、模式切换均应用对应权限；模式切换不得将历史质检信息带入 qc 表单。禁用状态须同时阻止变更回调写入；隐藏区域不保留占位。没有质检区域的面板无需额外新增。验收覆盖默认模式、四种显式模式、切换后的权限与质检显隐，以及 qc 不加载历史质检信息。

## 目标与场景

整段语义面板加载配置并订阅消息后发送 PLATFORM_READY（target=scenario，无载荷）。接收 source=scenario 的 SCENARIO_DATA_INIT，payload 直接为 null 或原 globalLabelAttributes 数组（每项 labelId、name、labelAttributes），不增加包装。null 表示初次标注，恢复配置默认值；数组按 labelId 完整回显，缺失分组清空属性，[] 清空全部，不回发。未初始化前不提供有效收集；暂存、提交均沿用既有结果结构且不新增必填校验。任务或样本变化重置、重发就绪，卸载注销监听。

全局标签面板已按四种模式实现：不传 `mode` 时按 `annotation` 开放编辑，`re` 返修允许编辑，`qc` 与 `readonly` 禁用属性并拦截变更回调；未知模式保持禁用。当前无质检表单，也不加载历史质检信息。此实现说明替代上文仅文档调整的迁移状态描述，仅适用于本面板。

具身智能工作台通过 `/scenario-iframe/embodied/:taskId/:itemId?layoutId=global-label-panel` 展示样本级全局标签配置。

## 字段与交互

- 四种模式由路由 `mode` 决定：`annotation`（默认）和 `re` 可编辑业务表单；`qc`、`readonly` 禁用全部业务表单项，并在变更处理入口阻止写入。模式切换即时生效，保留已有临时值；缺省模式为 annotation，未知模式不开放编辑。
- 当前面板没有质检区域，不额外创建质检表单；后续若增加质检区域，仅在 `qc` 模式展示并允许填写，且不加载历史质检信息，其他模式隐藏。
- 验收须覆盖四种模式初始状态及模式切换：只读模式下即使收到表单变更事件也不修改收集快照，切回标注模式后恢复编辑。

- 普适性表单视觉规则统一维护在 `src/styles/ant-design/form.less`；面板只保留标签分组、标题、分隔线和整体滚动布局，不重复定义字段及控件的通用样式。

- `GlobalLabelPanel.vue` 按全局标签返回顺序展示标题与属性表单，标签以 labelId 标识。
- 复用 PropertyForm 和现有 schema 转换，默认值、必填、只读、类型与选项由配置决定。
- 所有分组展开，分隔线区分，整体纵向滚动，适配深浅主题、窄屏与长标题。
- 每组独立维护临时编辑值，不读取已有标注，不直接调用保存或提交接口。
- 注册 `annotation-draft` 与 `annotation-submit`，均沿用公共标签面板协议返回 `{ data: { frames: [], globalLabelAttributes } }`，每项包含 labelId、name、labelAttributes；包含未编辑默认值，不新增提交专属校验。
- 配置未就绪或加载失败时返回 valid: false；空配置加载成功可收集空数组。每次返回独立快照，卸载时注销两个收集器。

## 状态与接口

- 使用 scenarioIframeApi.getLabelConfig(taskId, "GLOBAL")；过滤集中于 API，本次仅本地过滤，不向后端新增查询协议。
- 加载时展示 Spin，空集合展示统一空状态，失败沿用全局请求错误处理和一次业务错误提示。
- 任务变化重置配置与编辑值，忽略过期响应；卸载后不再写入状态。
- 不增加 mock，不影响已有真实接口及其他场景。

## 验收

入口可以加载面板；仅显示配置中的全局标签；相同属性 ID 在不同标签之间独立编辑；旧调用不传 labelType 保留完整响应。无保存、提交及标注查询请求。

## ??????

- ?? embodied/action-segments-panel??? object?????????????????
- ACTION_SEGMENTS_SYNC ???? { items: [{ id: number, name: string, labelId, start, end, status, values }], activeId?: number | null }?????????????? property ?? emptyAction ??????????????
- ACTION_SEGMENT_ID_CHANGE ?? { id: number | null }??????? scenario ???????? property??????????? property?????????
- ACTION_SEGMENT_CHANGE { labelId, start, end, status } ????????????????property ? ACTION_PROPERTY_FORM_SYNC ??????????? object???? values ??????????????
- ACTION_PROPERTY_FORM_READY ????????????????????????????????????????
- ??? labelId ?? getLabelConfig ???????? name ????????????????????????ID ???????? A01???????????????? ??confirmed ???????
- ???????????????? property ???????????????/????????????
- ???????????????????ready ????????????????????????????????
