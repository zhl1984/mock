# 标注同步 · syncAnnotations 等

syncAnnotations 是内置的通信业务封装，负责发送 ANNOTATIONS_SYNC，不调用 HTTP API。场景先完成业务数据和画布更新，再将完整结果同步给平台。

场景先更新本地业务数据与绘制结果，再广播 ANNOTATIONS_SYNC。

## 全量快照

```js
client.syncAnnotations({ action: "sync", annotations: currentAnnotations });
```

初始化或全量对账使用 sync，annotations 必传；空数组清理过期标注与激活。面板就绪后读取最新快照，避免使用创建前的旧数据。

医疗等多帧工作台在全量同步之外，向 `label` 另发自定义消息 `ACTIVE_FRAMEID_SYNC`，载荷只有 `{ frameId }`。`frameId` 为安全整数或非空字符串。标签面板保留最近一次全量 `annotations`，只展示 `annotation.frameId` 与当前帧相同的普通对象；底部全局标签不参与过滤。两条消息谁先到都保留，之后的全量同步沿用已收到的帧号。标注没有 `frameId` 时不进入当前帧列表。当前选中框被帧过滤掉时只清除面板高亮，不发送 `annotation-activate`。从未收到该消息时仍展示全量，2D 等单帧场景不用发送。无效帧号被忽略，不清除已经生效的帧。它不进入 `syncAnnotations`，由场景 `post` 发送。完整入站契约见[已支持的面板](./platform/panels.md)中的 `health/label-panel`。

### 2D 对象批注

宿主在标注快照顶层提供已保存标注的 `annotationObjectId`。画布选中、显隐和删除继续使用 `annotationId`。

```js
client.syncAnnotations({
  action: "sync",
  annotations: [
    {
      annotationId: "front-id",
      annotationObjectId: 8321,
      annotationName: "车",
      annotation: { labelId: 1 },
    },
  ],
});
```

标签面板通过 `PROPERTY_OBJECT_SYNC.qualityTarget.annotationObjectId` 把后端主键转发给属性面板。联调时为已保存的对象填写批注，确认 POST 正文携带数字 `annotationObjectId` 和 `annotationObjectName`。目标还没有后端主键时，表单显示提示并保留输入内容。

### 医疗保存后刷新

新增框保存成功后，fe-health 通过 `ANNOTATION_RESULTS_REFRESH` 请求标签面板重新查询以回填后端 ID。刷新全局标签时，公共面板使用缓存的完整标注及当前帧重建普通对象，再校验选择；全局标签为空也不会清掉普通对象。只有宿主明确同步空 `annotations` 才清除普通对象，无须通过额外同步消息恢复列表。消息及保存格式不变。

联调时，在当前帧新增并选中一个框，保存后等待查询返回，确认对象数量、框关联及选中属性保持一致，同时全局属性和 ID 正常回填。分别验证有/无全局标签、其他帧存在对象，以及明确同步空快照后再次刷新不恢复已删除对象。

## 单条动作

```js
client.syncAnnotations({
  action: "add", // add | update | delete | active
  annotation,
  annotations: currentAnnotations,
});
```

单条动作必须传 annotation，删除传删除前数据；可选全量列表不能替代单条动作。对象分配与失效关联清理由业务面板处理。

平台删除使用 onAnnotationsRemove(annotationIds)，激活使用 onAnnotationActive(annotationId)。当前平台 removeAnnotation(id) 发送单条 annotationId，与数组回调不同；需要在 onMessage 中显式适配。

平台不实时回传完整业务状态，暂存与提交时按用途收集。

## 健康质检批注定位（2026-11-12）

健康场景的质检布局 `qc` 使用公共历史面板展示正在审核和审核分组。对象批注点击发送 `ANNOTATION_ACTIVATE`，载荷为 `{ locate: "quality", trackId, annotationObjectId, openProperty }`。宿主按框 ID 选中对应框；只有 `trackId` 时选中该对象帧序最早的框。正在审核中的对象点击同时打开属性面板，历史点击只定位。

宿主用 `QUALITY_TARGET_INDEX` 把当前框索引发给质检 iframe，面板据此置灰已删除目标。删除当前问题发 `QUALITY_ISSUE_REMOVED`，对象批注保存成功发 `QUALITY_COMMENT_SAVED`。2D 和道路本轮不改原有激活载荷。

正在审核已有样本问题时，点击该行或标题栏「样本批注」会让 `SAMPLE_COMMENT_OPEN` 携带 `{ id, description, issueLevel, editable }`。宿主通过 `SAMPLE_COMMENT_REFRESH` 原样转交；弹窗直接回填正文和级别，不请求审批历史接口。正在审核的样本批注可编辑，保存按原问题 ID 更新；无现有样本批注时才新增。

弹窗尚未就绪时，宿主在 `MODAL_READY` 后重发载荷。联调检查首次打开和重复打开都显示当前行的内容，且不新增历史查询请求；无现有批注时清空旧草稿。

样本批注弹窗采用 480px 紧凑布局，标题栏与底部操作栏使用场景背景，正文与输入框分层显示；标题 16px，字段与正文 14px，取消/保存按钮 72×34px，关闭图标 18×18px、点击区域 32×32px。暗色主题按设计稿展示描边、蓝色主按钮和单选，保留批注内容前的红色星号必填标识及空值错误提示。此次仅调整外观，宿主打开、回填、保存与关闭消息接入不变。

## 业务聚合示例

```js
/** 场景统一编排新增：先维护本地数据和画布，再同步平台。 */
function addAnnotation(annotation) {
  currentAnnotations = [...currentAnnotations, annotation];
  renderer.add(annotation);
  client.syncAnnotations({
    action: "add",
    annotation,
    annotations: currentAnnotations,
  });
}
// 原生通信等价入口：按同样契约发送，不要与上面的调用重复执行。
// client.post("ANNOTATIONS_SYNC", { action: "sync", annotations: currentAnnotations });
```

renderer 和 currentAnnotations 由接入业务维护；SDK 不替场景实现画布，也不会自动持久化。

样本批注弹窗不区分场景类型：`SAMPLE_COMMENT_REFRESH` 携带有效 `{ id, description, issueLevel }` 时回填并调用 `updateQualityIssue`；没有现有批注时调用 `saveQualityIssue`。对象批注同样在已有问题时调用 `updateQualityIssue`，保留原问题 ID。

健康场景对象批注保存成功后发送 `QUALITY_COMMENT_SAVED` 刷新历史，再发送 `PROPERTY_PANEL_CLOSE` 关闭属性面板；保存失败不关闭。

正在审核卡片存在但批注数组为空时，保留标题和审核人，正文区域左对齐显示弱化文字“暂无”，沿用卡片背景和分隔线，不显示空状态插图。

正在审核的批注整行（含内边距）可点击；标题与正文点击只触发一次选择。删除按钮独立处理并阻止冒泡，不触发批注选择。正在审核中的删除按钮默认使用次要文字色，鼠标悬停或键盘聚焦时图标变为主题危险色，并显示圆角背景；悬停提示“删除批注”，点击不触发整行选择。

健康场景审核历史由 `layouts/health/QcHistory.vue` 使用 `<script setup lang="ts">` 和模板实现，继续复用公共历史组件，查询和消息契约不变。

深色卡片中“正在审核...”为 `#dce6f5`，审核人和批注正文为 `#b7c4d7`；已删除记录仍灰化，浅色文字保持原主题色。

深色面板的搜索放大镜与筛选图标统一使用 `rgb(135, 152, 177)`，样本批注图标使用 `rgb(183, 196, 215)`；浅色沿用主题文字色，输入文字和占位符不受影响。

审核批注面板的样本批注入口为标题旁的描边对话图标按钮，悬停提示“样本批注”，继续发送原有样本弹窗消息。当前审核及历史卡片统一为细边框、5px 圆角、12px 卡片间距；等级标签为透明描边胶囊，已删除对象的文字和标签同步灰化。在联调示例中检查深浅主题、长批注换行、样本入口、当前批注选择与删除，消息参数、权限和接口不变；右侧宿主工具栏由接入工作台保留。

审批历史查询统一使用 `getQualityRecords`，查询参数支持 `itemId`、`keyword`、`issueLevel` 和分页，返回 `{ current, history }`；移除独立的 `getQualityReviewRecords`。健康场景及其公共属性面板同步接入；2D 历史面板同步读取 current.issues 和 history.list[].issues，保留问题 ID 并按历史分组 ID 分卡；current 为 null、空历史均显示合法空态。road 的旧扁平列表仍需后续适配。

公共属性面板、标签面板与审核批注面板的关闭图标均使用 `CloseCircleOutlined` 和 `font-lg` 字号。32×32px 点击区在标题栏内垂直居中，距标题栏右边缘 4px。
在面板联调中选择 `2d/qc` 或 `2d/qc-history`，用同时包含样本和对象批注的样本验证卡片。比如两条批注的 `createdAt` 分别为 10:20 和 10:25，归档 `recordTime` 为 `2026-10-22T10:30:00+08:00`。正在审核卡头显示 10:25，已归档卡头显示 10:30，时间均在审核人上方。每行目标右侧为等级、下方为正文。切换浅色和深色主题时，卡头分别显示浅蓝灰和深灰蓝背景。用正文搜索只留下 10:20 的批注时，卡头时间应保持一致；点击批注仍使用原问题 ID。现有消息契约继续适用。

公共属性面板、标签面板和审核批注面板的标题栏均按内容确定高度，上下及左侧内边距为 12px，右侧为 4px，底部保留 1px 分隔线。属性面板在各对象身份模式下沿用相同布局，关闭图标使用 `--dm-text-2`。`PropertyForm` 表单滚动区四周内边距均为 12px。

在点云工作台切换「标注对象」和「审核批注」，两个标题栏均高 48px，上下内边距为 0，左侧为 12px，右侧为 8px。面板外框均为 1px，左侧圆角均为 8px。验收时检查整体底色、底部分隔线、关闭按钮位置及图标颜色是否一致，深色模式下关闭图标均为 `#8798b1`。
