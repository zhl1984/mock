# 具身智能标注对象 · label

入口 `/scenario-iframe/embodied/:taskId/:itemId?layoutId=annotation-objects-panel`，通信身份 `label`。这是对象卡片面板，顶部只展示 NORMAL 标签；整段语义也使用 label 身份，因此初始化和对象状态应定向对应 iframe，避免给不同布局发送错误载荷。

## 接入流程

1. 面板加载 NORMAL 标签配置、注册订阅后发送 `PLATFORM_READY`（target=scenario）。
2. 场景以 `SCENARIO_DATA_INIT` 初始化 null 或接口的 `{ FRAME }`，并发送当前片段 state。
3. 点击对象标签发出一次 `PLATFORM_ANNOTATION_TOOL_CLICK { labelId, tool }`，tool 直接取该标签 `toolBinding.toolCode`。当前仅支持一个矩形工具绑定；未配置时按钮禁用。场景负责启用工具、绘图、生成唯一名称。顶部不维护激活态。
4. 场景使用 `syncAnnotations` 发送所有帧的完整绘图快照。面板更新存活关系和绘制数据，保留本地尚未保存的业务属性。
5. 名称/标签修改发 `PLATFORM_ANNOTATION_SYNC { annotationId, name, labelName }`，场景更新框旁文案。属性和 track 不立即回传，收集时一起组装。
6. 删除二次确认后发 `ANNOTATION_REMOVE { annotationIds }`，场景删除对应绘图后再同步完整快照。不要只发一个 delete 动作而缺少完整列表。

业务对象包含 `annotations: []`，当前一对象一绘图；绘图只能归属一个对象。卡片按对象而非框渲染，文案修改/删除会覆盖其全部子标注。本次不定义多个绘图的后端几何格式；frontObject 由场景提供，面板不解析、不改坐标。

## 初始化与片段范围

下面示例的 101 请替换为实际 NORMAL 标签 ID，属性 1001 替换为实际配置属性 ID。对象名称始终由场景生成，已有接口 ID 与绘图 annotationId 应保持对应。

```ts
const objects = [
  {
    id: 1,
    name: "商品 1",
    labelId: 101,
    trackId: null,
    source: "HUMAN",
    reviewAction: "ADD",
    originObjectId: null,
    labelAttributes: {
      "1001": "红色",
      _meta: { time: 0.2, frameId: 6 },
    },
    // 绘制协议由实际场景定义，下面只演示原样携带，不规定坐标字段。
    classAttributes: { frontObject: {} },
  },
  {
    id: 2,
    name: "商品 2",
    labelId: 101,
    trackId: null,
    source: "HUMAN",
    reviewAction: "ADD",
    originObjectId: null,
    labelAttributes: {
      "1001": "蓝色",
      _meta: { time: 1.2, frameId: 36 },
    },
    classAttributes: { frontObject: {} },
  },
];

scene.post(
  "SCENARIO_DATA_INIT",
  {
    FRAME: objects.map((object) => ({
      frameId: object.labelAttributes._meta.frameId,
      objects: [object],
    })),
  },
  { target: "label" },
);

scene.post(
  "SCENARIO_STATE_CHANGE",
  {
    segmentId: "segment-1",
    segmentList: [{ id: "segment-1", start: 0, end: 1 }],
  },
  { target: "label" },
);

// 首帧和绘图变化后都传全部帧。新增对象使用稳定临时 annotationId；
// 新增绘图可以不带接口 id，收集时会创建 frontId。
scene.syncAnnotations({
  action: "sync",
  annotations: objects.map((object) => ({
    annotationId: String(object.id),
    annotationName: object.name,
    annotation: object,
  })),
});
```

此时只展示时间 0.2 秒的“商品 1”，但仍可以关联其他帧的“商品 2”。筛选使用 `_meta.time` 的秒数闭区间 `[start, end]`；没有激活片段或范围未完成时不显示卡片。帧号读取 `_meta.frameId`，不从 frontObject 或帧率推算。初始化 FRAME 分组可补充缺失的帧号，时间仍必须显式提供。

## 表单和关联

面板铺满宿主容器，外侧保留 8px 间距；对象卡片和表单随容器宽度伸缩，超出高度统一纵向滚动。当前片段没有对象时，在剩余区域水平、垂直居中展示空状态图标及文案“当前片段无画面对象。请选择对象标签，在画面中绘框生成记录。”。

名称在全样本全部帧中校验必填和唯一，失焦后合法才同步场景；暂存允许不完整名称，提交拒绝重复。切换卡片标签保持名称、帧时间和几何，清空关联和旧标签属性，不带入默认值。

关联列表提供所有其他帧的同标签对象，按 track 去重，展示最早帧代表。同帧已有的 track 以及归并后会产生同帧冲突的 track 不可选。选择目标归并轨迹，为当前对象复制目标标签属性，保留本对象 `_meta`；后续属性编辑不传播。清除关联仅拆出当前对象。两个对象关联后名称仍独立，trackId 表示它们是同一个实体，不合并场景中的框。

annotation/re 模式可编辑；qc/readonly 禁用所有表单、绘图和删除。未收到有效初始化前持续 loading；配置失败允许重试。切样本清空缓存、初始化基准和确认窗口。

## 收集结果

面板参与 `annotation-draft`、`annotation-submit`，返回 `{ FRAME: [{ frameId, objects }] }`，保存范围始终包含全部帧，不局限于当前片段。提交检查名称、标签、元信息、同帧轨迹和属性必填约束；暂存允许草稿，但缺失帧归属会返回失败，防止静默漏存。

新增人工对象仅提交 frontId，不把场景临时 ID 当接口 id；已有人工保留 id。未改模型不写入人工快照，编辑模型生成 MODIFY + originObjectId；删除模型生成 DELETE + originObjectId + classAttributes:null，删除人工直接省略。绘制信息使用最新场景快照，表单信息使用面板缓存。初始化基准和实时绘图分开保存，用来识别这些差异。

## 在验证页演练

在[新开发面板验证](./validation.md)增加 label 面板，填写真实 taskId/itemId 和 `layoutId=annotation-objects-panel`。使用自定义事件依次发送上例 SCENARIO_DATA_INIT、SCENARIO_STATE_CHANGE、ANNOTATIONS_SYNC 的 payload，target 选择 label。绘图工具请求只记录消息，不会在验证页自动画框；可手动补充新标注并全量同步。

验证重复名称、切标签清空、跨片段关联、属性复制后独立、取消关联、删除取消/确认、切样本和四种模式，再发两种收集检查 FRAME。验证页没有真实场景画布，新协议的框文案更新也需由实际场景消费；不要把日志中的出站成功当成场景业务已经完成。
