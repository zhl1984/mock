# 具身智能标注对象面板

## 当前自主初始化契约

初始化发送 `{ annotations: 查询返回的 FRAME 数组 }`。增量 ANNOTATIONS_SYNC 为 `{ action, annotation: 对象 }`，对象以 id 标识，删除只需 `{ id }`。未知 update 不创建，重复 add 不追加，重复 delete 无副作用；初始化前按顺序缓存。旧 annotations 全量入口保留读取兼容。

面板自行 queryAnnotations 查询全部 FRAME，不接收 SCENARIO_DATA_INIT。成功后 PLATFORM_STATE_CHANGE 的 payload 为 `{ annotations: initial.FRAME ?? [] }`，空结果为 `{ annotations: [] }`，不补写 \_meta。失败或过期响应不发布成功状态。

## 目标与场景

入口 `embodied/annotation-objects-panel`，身份 label。顶部展示 NORMAL 标签，每次点击发送一次绘图工具请求，tool 读取标签 `toolBinding.toolCode`，当前只支持一个矩形工具绑定，不硬编码工具编码、不维护激活按钮状态。没有工具绑定时禁用绘图按钮。场景绘制后通过内置 syncAnnotations 传入全部帧标注，面板按当前激活片段时间展示对象卡片。

## 数据与展示

面板宽高铺满宿主容器，外侧仅保留 8px 内边距；对象卡片和内部表单横向占满可用宽度，不设置最大宽度。列表使用剩余空间，内容超出时由面板统一纵向滚动；加载和空态使用剩余区域，空态图文水平、垂直居中，不拉伸单张卡片的表单间距。当前片段没有对象时，展示空状态图标及文案“当前片段无画面对象。请选择对象标签，在画面中绘框生成记录。”。

面板一张卡片是业务对象，包含 annotations 数组；当前每个对象只绑定一条绘图标注，一条标注不得归属多个对象。名称由场景生成，面板不自行生成或递增。name、labelId、trackId 使用已有字段；labelAttributes 只保存标签属性值，删除旧 \_meta，不迁移；其他扩展字段保留在 classAttributes.frontObject。

查询初始化建立历史快照；场景增删改直接携带 `{ action, annotation: { id, frameId, classAttributes: { frontObject: { time, ...绘制内容 } }, ...业务字段 } }`。时间读取 frontObject.time，帧号读取顶层 frameId；初始化可从 FRAME 分组补充帧号。场景回传不重置本地编辑。

SCENARIO_STATE_CHANGE 使用现有 `{ segmentId, segmentList: [{ id, start, end, ... }] }`；可分次发送激活身份或列表。无激活片段或时间未完成时显示空态，不自动选择。时间区间按闭区间 start <= time <= end 筛选，缺少时间不猜测帧率。统计展示当前片段内对象数，收集覆盖全部帧，不能因筛选删除其他片段数据。

## 交互

- 点击可用对象标签后该按钮保持激活外观，点击其他标签切换激活项；收到场景 `ANNOTATIONS_SYNC` 的 `add` 或 `SCENARIO_DRAW_CANCEL` 后清除激活。切换任务、样本或权限变为只读时清除激活，保留标签原有绘制事件和参数。

- 卡片帧号为可点击的定位入口，发送 `PLATFORM_FRAME_LOCATE { frameId }` 给场景，由场景跳转到对应的 1 基帧号。定位不修改标注、不触发保存，质检和只读模式仍可使用；未知或非正整数帧号不提供定位。scenario.js 显式分支交给 onFrameLocate，测试 Viewer 回显当前位置并同步面板，实际播放器 seek 由场景实现。

- 名称必填，全样本所有帧去首尾空白后精确比较唯一；失焦及提交校验，非法草稿不发送名称更新。切标签不改名称、帧时间和绘制数据，仅清空 trackId 和全部标签属性值（保留帧时间和绘制数据），不填旧配置默认值。
- 关联为单向根引用：B 关联 A 后仅 B 显示 A，A 不显示 B。候选只提供更早帧同标签的根对象，不提供已指向其他根的成员；因此 C 只能选择 A，不能选择 B。A 改关联 X 时，所有原先指向 A 的对象统一改指向 X，不形成链式中转或循环。子对象单独改关联或取消只移动自己，不影响原根和其他成员。同帧实体冲突继续禁止；切标签、删除根后按剩余合法成员恢复根。
- trackId 继续表示实体分组，关联方向存于 `classAttributes.frontObject.relationRootId`：根为 null，成员指向根对象身份。查询后如对象接口 id 变化，优先使用同 track 的明确根恢复方向；仅有历史 trackId 的旧数据以最早帧成员作为根。未编辑的旧数据不因迁移自动生成模型覆盖。
- 选择关联时只为当前对象深拷贝一次目标根的属性表单值，不复制名称、标签、帧号、时间、关联字段和几何。根重定向时后续对象只变更关联方向和实体分组，不重新复制它们的属性；后续属性编辑互不传播。取消关联不清空已经复制的属性。
- 选择、取消或重定向关联后，逐条向场景发送轨迹 ID 实际变化的根和成员，使用已有 `PLATFORM_ANNOTATION_SYNC` update 载荷；无变化和冲突不发送。无效名称草稿不得随关联同步到画布；场景几何与对象属性保持原有归属。
- 用户修改名称或标签时，对对象所有 annotations 发送 `{ annotationId, name, labelName }`；不发送属性、track 或绘图数据。收集再组装这些本地属性。
- 删除使用原生 Message 二次确认，确认发送 `{ annotationIds }`，对象包含多标注时全部删除。场景全量同步确认移除后清理对象；取消不改数据。删除期间不重复发起，切样本或对象失效时销毁确认框。
- 传入 `taskMode` 和 `itemMode` 时，审核模式或样本不可编辑时禁用绘图、改名、标签、关联、属性及删除；其他有效模式且样本可编辑时允许编辑。缺少新参数的旧接入方保留原 `mode` 规则。帧定位始终可用，不新增质检区域。

## 通信与接口

面板订阅及配置准备完发送 PLATFORM_READY target=scenario。出站 PLATFORM_ANNOTATION_TOOL_CLICK target=scenario `{ labelId, tool }`（tool 为标签绑定的 toolCode）；PLATFORM_ANNOTATION_SYNC target=scenario `{ action: "update", annotationId, annotation }`，关联变更时 annotation 仅含 trackId；ANNOTATION_REMOVE target=scenario `{ annotationIds: string[] }`。接收场景数据与状态不原样回发。切样本重置并隔离过期响应，卸载注销收集、消息与确认框。

## 关联索引与更新时机

- 对象新增、删除、标签、帧号、时间或关联方向变化时更新关联索引；初始化及样本重置清空缓存。普通属性表单、名称和几何坐标编辑不重新计算关联候选，名称只刷新候选展示文案。
- 根对象按实际帧号排序，用游标累积严格早于当前对象的同标签候选，只计算当前片段对象；不遍历空白帧。切换片段或修改片段边界时刷新当前候选，不重建全样本根索引。
- `trackId` 表示实体分组，根也可能有值，因此过滤依据是单向关联根身份，不能直接删除所有非空 trackId 的对象。关联根批量解析一次，渲染卡片、关联操作和收集不得为每个候选重复扫描全样本查根。
- 关联索引缓存不持有属性值，选择关联仍读取目标最新属性，仅复制一次；属性后续独立编辑。

## 收集与校验

annotation-draft 允许不完整草稿；annotation-submit 校验所有帧对象名称必填/唯一、NORMAL 标签、时间/帧号、同帧 track 唯一和标签必填/约束属性。返回 `{ FRAME: [{ frameId, objects }] }`，新增 frontId、已有人工保留 id；未编辑 MODEL 不提交，编辑模型新建 MODIFY 并关联 originObjectId，删除 MODEL 新建 DELETE，删除 HUMAN 直接省略。所有绘制数据从最新场景快照保留，不把临时绘图 ID 当接口 ID；初始化快照独立用于区分新增、编辑和删除。帧分组全部保留空数组以表达清空。缺少帧归属不能静默丢数据，收集返回失败。

## 验收

全量同步幂等、不同到达顺序、绘制更新不丢本地属性；跨片段筛选不影响收集；名称跨帧冲突；标签切换清空；关联去重、同帧排除、复制后独立、取消拆分；HUMAN/MODEL 保存删除；四种模式；配置失败重试、初始化 loading、切样本清理；Demo 注册契约和可复制联调示例同步。

对象标签绘图按钮仅在已激活有效片段且当前播放秒数位于闭区间 start <= time <= end 时可用；未收到时间、时间无效或无激活片段时禁用且不发送工具激活事件。当前位置通过现有 SCENARIO_CURRENT_TIME.time 同步，支持分次消息；切换样本清空时间。按钮状态和事件处理共用条件，其他对象编辑行为不变。

### 按实际帧号累积关联候选

标注对象面板按实际帧号升序展示，同帧保持原顺序，未知帧排最后。候选只允许同标签且严格早于当前对象帧号的根对象。将实际存在的根对象排序，以游标逐步加入 labelId 候选池，只为当前片段可见对象生成下拉选项；不遍历空白帧，不按片段顺序推断先后。新增、删除、关联、标签、帧号或时间变化后更新缓存，普通属性、名称及坐标变化不重算候选。已有历史方向保留，不因候选过滤而改写数据；新选择由同一规则校验并保留同帧实体冲突检查。

Frame display and ordering use classAttributes.frontObject.frameIndex. frameId remains the database grouping identity. Tool payload: { labelId, tool, color, labelName, config: labelConfig } (complete label configuration). Saved color belongs to frontObject.color.

PLATFORM_ANNOTATION_SYNC sends exactly one update for the edited annotation: { annotationId, action: "update", annotation }. annotation contains the current annotation data, preserving identity and geometry. No sibling or related-object broadcasts.
