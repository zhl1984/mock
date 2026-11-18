# 具身智能标注对象面板

## 当前自主初始化契约

初始化完成后向场景发送一次完整 annotations 用于绘制。日常 ANNOTATIONS_SYNC 使用 `{ action: "add" | "update" | "delete", annotation }`，新增/修改的 annotation 为 `{ annotationId, annotation: 绘图数据 }`，删除只需 `{ annotationId }`。面板按标注 ID 增删改，保留其他记录和已编辑的标签属性；未知 update 不创建对象，重复 add 不追加重复记录，重复 delete 无副作用。初始化前收到的增量按顺序缓存。显式 annotations 全量入口保留兼容，日常操作不使用。

面板自行 queryAnnotations 查询全部 FRAME，不接收 SCENARIO_DATA_INIT。查询成功建立历史基准后发送 PLATFORM_STATE_CHANGE { annotations }，每项 annotationId 为 String(接口 id)，annotation 保留完整对象并在 labelAttributes.\_meta 补帧号。保留既有时间元信息，不推测帧率或几何；场景接收完整标注列表自行回显。加载失败和过期响应不发布成功状态。下文旧 DATA_INIT 说明废止。

## 目标与场景

入口 `embodied/annotation-objects-panel`，身份 label。顶部展示 NORMAL 标签，每次点击发送一次绘图工具请求，tool 读取标签 `toolBinding.toolCode`，当前只支持一个矩形工具绑定，不硬编码工具编码、不维护激活按钮状态。没有工具绑定时禁用绘图按钮。场景绘制后通过内置 syncAnnotations 传入全部帧标注，面板按当前激活片段时间展示对象卡片。

## 数据与展示

面板宽高铺满宿主容器，外侧仅保留 8px 内边距；对象卡片和内部表单横向占满可用宽度，不设置最大宽度。列表使用剩余空间，内容超出时由面板统一纵向滚动；加载和空态使用剩余区域，空态图文水平、垂直居中，不拉伸单张卡片的表单间距。当前片段没有对象时，展示空状态图标及文案“当前片段无画面对象。请选择对象标签，在画面中绘框生成记录。”。

面板一张卡片是业务对象，包含 annotations 数组；当前每个对象只绑定一条绘图标注，一条标注不得归属多个对象。名称由场景生成，面板不自行生成或递增。name、labelId、trackId 使用已有字段；标签属性使用 labelAttributes，保留 `_meta: { time: 秒数, frameId: 帧号 }`，其余扩展字段也放在 labelAttributes。frontObject 只包含场景绘制信息，面板不解析或修改。

初始化 SCENARIO_DATA_INIT 为 null 或 `{ FRAME: [{ frameId, objects: 接口对象数组 }] }`，建立历史快照及表单；加载前持续 loading。场景调用 syncAnnotations({ action: 'sync', annotations }) 传完整快照，标准条目 `{ annotationId: string, annotationName: string, annotation: { ...接口对象字段 } }`；annotation 内 labelAttributes.\_meta 必须携带时间和帧号。已有记录的 annotationId 与 String(接口 id) 一致，新增使用稳定临时 ID。初始化与同步先后到达均保留最新绘制快照，表单按对象身份缓存，场景回传不重置本地编辑。

SCENARIO_STATE_CHANGE 使用现有 `{ segmentId, segmentList: [{ id, start, end, ... }] }`；可分次发送激活身份或列表。无激活片段或时间未完成时显示空态，不自动选择。时间区间按闭区间 start <= time <= end 筛选，缺少时间不猜测帧率、不从 frontObject 回退。统计展示当前片段内对象数，收集覆盖全部帧，不能因筛选删除其他片段数据。

## 交互

- 卡片帧号为可点击的定位入口，发送 `PLATFORM_FRAME_LOCATE { frameId }` 给场景，由场景跳转到对应的 1 基帧号。定位不修改标注、不触发保存，质检和只读模式仍可使用；未知或非正整数帧号不提供定位。scenario.js 显式分支交给 onFrameLocate，测试 Viewer 回显当前位置并同步面板，实际播放器 seek 由场景实现。

- 名称必填，全样本所有帧去首尾空白后精确比较唯一；失焦及提交校验，非法草稿不发送名称更新。切标签不改名称、帧时间和绘制数据，仅清空 trackId 和全部标签属性值（保留 \_meta），不填旧配置默认值。
- 关联下拉仅含其他帧同标签对象，按 track 去重，代表选择帧号最早的一条。同帧已被其他对象占用的 track 不可关联。选择后合并当前 track 到目标 track，并只复制当前对象的目标标签属性，保留本对象 \_meta；后续属性修改不扩散。没有 track 的目标分配稳定 UUID；取消关联仅拆出当前对象并分配新 UUID。名称保持各对象唯一，不因关联改名。
- 用户修改名称或标签时，对对象所有 annotations 发送 `{ annotationId, name, labelName }`；不发送属性、track 或绘图数据。收集再组装这些本地属性。
- 删除使用原生 Message 二次确认，确认发送 `{ annotationIds }`，对象包含多标注时全部删除。场景全量同步确认移除后清理对象；取消不改数据。删除期间不重复发起，切样本或对象失效时销毁确认框。
- annotation/re 可编辑；qc/readonly 禁用绘图、改名、标签、关联、属性及删除，不新增质检区域。

## 通信与接口

面板只调用 getLabelConfig(taskId, NORMAL)，不查询标注接口、不自行保存。订阅及配置准备完发送 PLATFORM_READY target=scenario。出站 PLATFORM_ANNOTATION_TOOL_CLICK target=scenario `{ labelId, tool }`（tool 为标签绑定的 toolCode）；PLATFORM_ANNOTATION_SYNC target=scenario `{ annotationId, name, labelName }`；ANNOTATION_REMOVE target=scenario `{ annotationIds: string[] }`。接收场景数据与状态不原样回发。切样本重置并隔离过期响应，卸载注销收集、消息与确认框。

## 收集与校验

annotation-draft 允许不完整草稿；annotation-submit 校验所有帧对象名称必填/唯一、NORMAL 标签、时间/帧号、同帧 track 唯一和标签必填/约束属性。返回 `{ FRAME: [{ frameId, objects }] }`，新增 frontId、已有人工保留 id；未编辑 MODEL 不提交，编辑模型新建 MODIFY 并关联 originObjectId，删除 MODEL 新建 DELETE，删除 HUMAN 直接省略。所有绘制数据从最新场景快照保留，不把临时绘图 ID 当接口 ID；初始化快照独立用于区分新增、编辑和删除。帧分组全部保留空数组以表达清空。缺少帧归属不能静默丢数据，收集返回失败。

## 验收

全量同步幂等、不同到达顺序、绘制更新不丢本地属性；跨片段筛选不影响收集；名称跨帧冲突；标签切换清空；关联去重、同帧排除、复制后独立、取消拆分；HUMAN/MODEL 保存删除；四种模式；配置失败重试、初始化 loading、切样本清理；Demo 注册契约和可复制联调示例同步。


对象标签绘图按钮仅在已激活有效片段且当前播放秒数位于闭区间 start <= time <= end 时可用；未收到时间、时间无效或无激活片段时禁用且不发送工具激活事件。当前位置通过现有 SCENARIO_CURRENT_TIME.time 同步，支持分次消息；切换样本清空时间。按钮状态和事件处理共用条件，其他对象编辑行为不变。
