# 具身智能全局标签面板

提交校验提示应明确所属面板和失败原因。操作片段区分待确认、动作标签缺失及时间范围无效，错误携带片段字段路径；加载未就绪不混用提交失败提示。状态徽标仍保留简短文案。

## 视频位置与帧模式

场景在操作片段、动作属性面板 READY 后发送 `SCENARIO_VIDEO_METADATA { duration, totalFrameCount, avgFps }`，单位分别为秒、总帧数、场景归一后的帧率。当前位置为 `SCENARIO_CURRENT_TIME { type: "time" | "fps", time, fps }`，fps 表示当前 1 基帧号，不表示帧率；旧 `{ time }` 保持秒模式兼容。

帧号按 `round(time * avgFps) + 1` 限制在 `[1, totalFrameCount]`，反向按 `(frame - 1) / avgFps` 换算并限制到时长。帧模式开始帧只读，结束帧仅允许正整数且不超过总帧数，结束须晚于开始；列表展示 `1-5 f`。元信息未就绪时禁止帧编辑、定位与确认。时间模式保留秒输入，已提供时长时不可超出时长。

内部状态、表单中继和后端 TIME_INTERVAL 的 startSeconds/endSeconds 始终为秒，切换模式不改写时间；帧换算不按三位小数截断，避免逐帧误差。切样本清除视频信息与位置。验收覆盖首尾帧、边界钳制、整数校验、模式切换、READY 补发和保存仍为秒。

## 面板通信身份（当前规则）

片段列表前置 ID 最大显示宽度为 64px，超长使用单行省略号，通过原生 title 查看完整 ID，避免挤压片段名称和时段。

为独立寻址四个面板，布局与测试工作台统一登记 `annotations`（对象）、`actions`（片段）、`actionProperties`（属性）、`global`（全局）。片段与属性的中继目标、来源判断同步使用这些身份；全局仍仅在收集时返回结果。无新增接口，验收覆盖独立定向、片段属性双向中继与原有广播。

## 面板自主初始化（当前规则）

四个布局不再接收 SCENARIO_DATA_INIT。标注对象自行 queryAnnotations 查询 FRAME（frameIds: [] 表示全部），操作片段查询 SEGMENT，全局标签查询 GLOBAL；属性仍由片段中继，不重复查询。查询完成后标注对象发送 PLATFORM_STATE_CHANGE { annotations }，片段发送 { segmentId: null, segmentList }，均为本面板完整状态。全局标签不向场景同步，仅收集时返回。失败不解除初始化等待，切样本和卸载忽略迟到结果，场景不再查询或发送初始化数据。此规则替代下文历史初始化说明。

## 片段通信当前契约

属性面板删除确认使用管理器注入的原生 `openMessage`，在场景宿主展示、无额外 iframe。取消不修改片段，确认保留修订号校验以避免删除新切换的片段。实现规则见根目录 `ui/message/requirements.md`，联调见 Demo 的 `platform/message.md`。

整段语义和操作片段面板在收到有效 SCENARIO_DATA_INIT 前持续显示 loading，不提前展示空态、默认表单或片段列表。null 是有效的初次标注初始化；非法载荷不能解除 loading。切换任务或样本重新等待初始化，READY 照常发出，不依赖 loading 结束。

当前 state 字段统一为 segmentList。表单同步事件为 PLATFORM_PROPERTY_FORM_SYNC；property 二次确认后向 object 发 PLATFORM_PROPERTY_DELETE（无载荷），object 删除当前项、清空激活并发 PLATFORM_STATE_CHANGE { segmentId: null, segmentList }，同时以 null 清空 property。property 接收 scenario 的 SCENARIO_CURRENT_TIME { time }，缓存最新时间，点击结束时间定位才插入；不再请求 CURRENT_TIME 回执。开始时间只读，无定位按钮。

片段 id 与当前 segmentId 统一为 number | string | null，支持前端生成的字符串身份；缺失 id 归一为 null，不生成替代身份，比较保留原类型（1 与 "1" 不相等）。null 表示尚未分配身份或未激活，不用于关联旧属性。

同步阶段接收编辑草稿，时间为空、暂时负数或精度未满足、status=null 不阻断同步；激活 ID 可先于列表条目到达。仅保留读取消息必需的结构保护，业务合法性放在确认与提交，暂存保留草稿。

操作片段与属性面板的空状态均使用 Ant Design Vue Empty 图标和统一文案；在各自可用内容区域水平居中、垂直略偏上，窄屏保留横向内边距。

无激活片段时 object 向 property 发送 PLATFORM_PROPERTY_FORM_SYNC payload=null；属性面板展示空状态“暂无操作片段，请新建片段开始标注。”，不展示表单及确认按钮。非 null 的完整表单表示存在激活片段，即使 labelId=null 也正常显示可编辑表单。

ActionForm 增加 labelName: string，空表单为 ""，选择标签时从配置填充，PLATFORM_PROPERTY_FORM_SYNC 和收集快照携带；兼容旧消息缺失名称时按空字符串处理，清空 labelId 同时清空名称。平台向场景同步的 segmentList 每项固定携带 labelName，初始化、属性编辑及删除后同步均保留；仅名称变更也触发同步。同标签的旧场景回传省略名称时保留平台缓存。

本节替代下文旧片段事件说明。object 向 scenario 发 PLATFORM_READY；接收 SCENARIO_STATE_CHANGE 完整 { segmentId: number | null, segmentList: [{ id, labelId, start, end, status }] }。点击条目只发送 PLATFORM_STATE_CHANGE { segmentId }，收到场景确认后再切换。概要更新按 id 合并，保留动态属性，删除移除属性，标签变化清空旧属性；相同回传不重复初始化 property。

object 接收 SCENARIO_DATA_INIT，payload 为 null 或 { SEGMENT: 接口对象数组 }；保存独立历史快照并恢复属性。历史场景片段沿用接口 ID，新片段仍有稳定的场景 ID，但收集时不传接口 ID。state 与初始化先后到达均可，不把初始化数据混入场景 state。

属性按片段 ID 独立缓存，切换及相同 state 回传不丢失，标签变化清空属性，删除清理当前缓存但保留历史快照。object 注册 annotation-draft、annotation-submit，返回 { SEGMENT }；初始化和 state 都就绪才收集，提交要求全部 confirmed。reviewAction 表示人工与模型的关系：独立人工标注始终为 ADD，更新已有人工 ADD 时保留 id 和 ADD；有模型来源的人工结果为 MODIFY，originObjectId 指向模型 ID。未编辑模型不写入人工快照，首次编辑模型创建人工 MODIFY，不沿用模型 id。删除 HUMAN 数据从快照省略；删除 MODEL 数据创建 HUMAN DELETE，originObjectId 指向模型 ID，classAttributes=null。新增人工结果提供唯一 frontId，已有人工结果保留 id。frontObject 使用 type=TIME_INTERVAL、startSeconds、endSeconds、confirmationStatus（CONFIRMED/PENDING/null）。切样本清空全部数据。

## 动作属性面板

- 时段帮助提示使用右侧对齐并让箭头指向触发按钮中心，窄面板内不得偏离目标；结束时间定位按钮均为 32px 正方形图标按钮，不保留文字按钮的横向内边距。
- 时段范围的开始、结束时间视为一个组合表单项，共用一处 FormItem help 提示，展示在两个输入框下方并从整项左侧对齐；两个输入框保留错误状态。动作标签及动态属性各自在对应输入框下方显示提示。
- 布局修正：面板根元素使用 font-base，标题使用 font-md，避免继承 html 的 100px 换算基准字号。内容滚动及内边距由原生 DOM 容器维护，不将布局 class 传给有子内容的 Spin；页头、底部按钮保持固定，仅中间内容滚动。
- 配置与权限分离：标注/返修模式下时间可先填写，不依赖标签配置加载成功。标签选择和完成确认仍等待配置就绪；加载失败提供重试标签配置操作，不绕过接口失败或伪造标签。重试不清空已填写时间和属性；任务/样本切换才清空。
- 入口：embodied/action-property-panel，通信身份 property。固定展示标题、时段范围、操作内容及动作标签；初始标题“未操作片段”，标签未选且不展示属性。选中后标题为标签名称，状态 pending 为待确认，confirmed 为已确认。四种模式沿用当前规则，无质检表单。
- 数据：面板自行调用 getLabelConfig(taskId)，暂展示 labels 与 globalLabels 全部返回标签，按 labelId 去重，不做 ACTION_SEGMENT 过滤；后端尚未支持该筛选。片段数据由 object 传入，不查询或保存业务结果。
- 时间：非负数，至多三位小数，步进 0.1 秒，不四舍五入。失焦时若两项均有值则要求 end > start；确认时两项必填。结束时间准星填入场景推送的最新秒数，开始时间只读。帮助文案为“按可观察的动作过程划分片段，核对起点与终点；相邻片段避免重叠和无意义空白。”
- 确认：校验时间、动作标签及动态属性全部规则，通过后 confirmed，按钮由“确认完成片段”变为信息样式“已完成片段”。校验失败不得改变状态。
- 状态：处理配置加载、空配置、失败、切任务/样本及卸载；业务同步消息按接收顺序应用，注销监听。只读/质检模式禁用表单变更，删除仍可用。Demo 同步契约及联调示例。
- 验收：初始空态、配置全量展示、四种模式、时间精度/顺序/失焦、当前时间推送、属性必填、标签重置、确认后编辑回退、删除取消/确认、外部同步不循环、迟到回执隔离。

## 当前模式规则

新增标注对象面板 `annotation-objects-panel`，身份 label；独立需求见 [标注对象面板](./annotation-objects/requirements.md)。NORMAL 标签、全帧绘图、当前片段过滤及 FRAME 收集均由该面板独立负责，不影响已有整段语义和片段面板。

统一使用以下四种模式，未传 mode 时默认 annotation。本规则替代旧的 quality / view 模式约定；旧名称不作为新协议可选值。本文历史记录中与本规则冲突的模式描述以本节为准；本次为需求与文档调整，不代表运行时代码已经完成迁移。

| mode               | 模式 | 业务属性表单                   | 质检表单（如有）                 |
| ------------------ | ---- | ------------------------------ | -------------------------------- |
| annotation（默认） | 标注 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| re                 | 返修 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| qc                 | 质检 | 全部禁用                       | 可填写、选择，不加载历史质检信息 |
| readonly           | 只读 | 全部不可操作                   | 不展示                           |

首次加载、模式切换均应用对应权限；模式切换不得将历史质检信息带入 qc 表单。禁用状态须同时阻止变更回调写入；隐藏区域不保留占位。没有质检区域的面板无需额外新增。验收覆盖默认模式、四种显式模式、切换后的权限与质检显隐，以及 qc 不加载历史质检信息。

## 目标与场景

整段语义面板加载配置并订阅消息后发送 PLATFORM_READY（target=scenario，无载荷）。接收 source=scenario 的 SCENARIO_DATA_INIT，payload 直接为 null 或原 GLOBAL 数组（每项 labelId、name、labelAttributes），不增加包装。null 表示初次标注，恢复配置默认值；数组按 labelId 完整回显，缺失分组清空属性，[] 清空全部，不回发。未初始化前不提供有效收集；暂存、提交均沿用既有结果结构且不新增必填校验。任务或样本变化重置、重发就绪，卸载注销监听。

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
- 注册 `annotation-draft` 与 `annotation-submit`，均沿用公共标签面板协议返回 `{ data: { GLOBAL } }`，每项包含 labelId、name、labelAttributes；包含未编辑默认值。暂存允许未完成；提交按各组 schema 校验必填、类型、枚举及范围，失败返回 valid=false 和 errors，路径为 GLOBAL.<labelId>.<attributeId>，并展示字段错误，不返回数据。
- 配置未就绪或加载失败时返回 valid: false；空配置加载成功可收集空数组。每次返回独立快照，卸载时注销两个收集器。

## 状态与接口

- 使用 scenarioIframeApi.getLabelConfig(taskId, "GLOBAL")；过滤集中于 API，本次仅本地过滤，不向后端新增查询协议。
- 加载时展示 Spin，由原生容器占满面板可用高度并水平、垂直居中；空集合沿用相同居中容器。表单仍按正常文档流整体滚动。失败沿用全局请求错误处理和一次业务错误提示。
- 任务变化重置配置与编辑值，忽略过期响应；卸载后不再写入状态。
- 不增加 mock，不影响已有真实接口及其他场景。

## 验收

入口可以加载面板；仅显示配置中的全局标签；相同属性 ID 在不同标签之间独立编辑；旧调用不传 labelType 保留完整响应。无保存、提交及标注查询请求。

对象标签绘图按钮不再校验当前时间与激活片段范围；时间缺失、越界或无激活片段时仍正常发送 PLATFORM_ANNOTATION_TOOL_CLICK { labelId, tool }，由场景校验处理。继续保留初始化、模式权限和工具绑定限制；对象列表仍按当前激活片段范围筛选。

标注对象的 FRAME 初始化、单对象消息和纯属性存储规则见 [标注对象需求](./annotation-objects/requirements.md)。

对象关联采用单向根引用，所有后续对象直接指向根；选择时只复制一次属性表单值，根重定向不覆盖后续对象属性。关联方向随 frontObject 保存，具体字段与历史数据兼容规则见同一需求文档。

关联候选采用全样本根/帧占用索引及当前片段候选缓存：按实际帧号排序并累积同标签根对象映射，仅为当前片段对象计算下拉。新增、删除或关联依赖字段变化才重建索引，普通属性、名称和坐标编辑不重算候选；片段切换只刷新可见候选，名称只更新选项文案。

### 按实际帧号累积关联候选

标注对象面板按实际帧号升序展示，同帧保持原顺序，未知帧排最后。候选只允许同标签且严格早于当前对象帧号的根对象。将实际存在的根对象排序，以游标逐步加入 labelId 候选池，只为当前片段可见对象生成下拉选项；不遍历空白帧，不按片段顺序推断先后。新增、删除、关联、标签、帧号或时间变化后更新缓存，普通属性、名称及坐标变化不重算候选。已有历史方向保留，不因候选过滤而改写数据；新选择由同一规则校验并保留同帧实体冲突检查。
