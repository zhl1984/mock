# API 接口 · client.api

本页介绍 client.api 的接口能力、参数、返回与示例。接口只负责请求，不自动收集数据或编排业务；完整流程见内置业务 API 下的暂存提交和质检审核。

## 原子接口 · client.api

| 方法与参数                              | 返回 / 用途                               |
| --------------------------------------- | ----------------------------------------- |
| getTaskInfo(taskId)                     | 任务与样本                                |
| getLabelConfig(taskId, labelType?)      | 标签配置；NORMAL、GLOBAL、ACTION_SEGMENT  |
| getFrames(itemId, query?)               | 分页帧；pageNo、pageSize                  |
| queryResources(itemId, input)           | 按必填 frameIds 查询资源                  |
| queryAnnotations(taskId, itemId, input) | 按 scope 查询分区；clearDeletes 默认 true |
| getQualityRecords(taskId, query?)       | `{ current, history }`；itemId 限定样本   |
| saveAnnotations(taskId, itemId, input)  | 保存完整人工快照，返回 boolean            |
| saveQualityIssue(taskId, input)         | 保存单条问题，返回问题 ID                 |
| submitSample(taskId, itemId)            | 提交样本，成功无返回数据                  |
| reviewSample(taskId, itemId, input)     | 审核，响应按实际业务收窄                  |
| getOhifMetadata(itemId)                 | 元数据，结构需业务收窄                    |
| getOhifStudy(itemId)                    | 含 studyInstanceUID 的 study              |

```js
const frames = await client.api.getFrames(itemId, { pageNo: 1, pageSize: 20 });
const history = await client.api.getQualityRecords(taskId, {
  itemId,
  pageNo: 1,
  pageSize: 10,
});
```

质检响应的 `current` 可为 `null`，当前问题位于 `current.issues`；分页历史位于 `history.list`，每个历史分组包含 `issues`。2D 面板消费这些分区，不能读取顶层 `list`。

每个实例独立复制 API 集合，覆写某实例不影响其他实例。原子 API 不自动收集面板数据。

## 更多接口示例

以下变量均由接入业务提供；这里展示调用关系，不在本站执行真实请求。

```js
// 查询依赖数据，ID 可使用 number 或 string。
const task = await client.api.getTaskInfo(taskId);
const config = await client.api.getLabelConfig(taskId);
const resources = await client.api.queryResources(itemId, { frameIds });
const annotations = await client.api.queryAnnotations(taskId, itemId, {
  scope: { targetTypes: ["GLOBAL", "FRAME", "SEGMENT"], frameIds },
  clearDeletes: true,
});
// 医疗能力按实际场景使用，元数据结构由业务收窄。
const metadata = await client.api.getOhifMetadata(itemId);
const study = await client.api.getOhifStudy(itemId);
```

```js
// saveInput 为完整人工快照，不是展示投影或删除 ID 列表。
const saved = await client.api.saveAnnotations(taskId, itemId, saveInput);
if (saved !== true) throw new Error("保存失败");
// submitSample 不隐式保存，由业务选择何时提交。
await client.api.submitSample(taskId, itemId);
// issueInput 必填 issueLevel、description，关联字段按业务提供。
const issueId = await client.api.saveQualityIssue(taskId, issueInput);
await client.api.reviewSample(taskId, itemId, { reviewResult: "APPROVED" });
```

saveInput 按分区提供 `{ GLOBAL?: T[], SEGMENT?: T[], FRAME?: [{ frameId, objects: T[] }], clearDeletes?: boolean }`，T 为 `ScenarioIframeAnnotationInput`。每个面板只收集自己负责的分区，例如动作片段返回 `{ data: { SEGMENT: [] } }`，整段语义返回 `{ data: { GLOBAL: [] } }`，不补其他空分区。场景按分区聚合后保存；省略分区表示不写入，显式空数组保留清空语义，FRAME 内空 objects 清空对应帧人工结果。

查询通过必填 scope 指定 targetTypes（GLOBAL、FRAME、SEGMENT），包含 FRAME 时必须提供 frameIds，空数组查询全部帧。返回对应 GLOBAL、SEGMENT 数组及 FRAME 帧对象数组。标签配置的动作标签类型为 ACTION_SEGMENT，与结果分区 SEGMENT 不同；标签级 toolBinding 为单个工具对象，允许为 null，属性级 toolBindings 仍为数组。

资源查询 frameIds 必填且非空、不重复。分页返回 pageNo、pageSize、total、list；study 返回 studyInstanceUID；元数据和审核响应为 unknown，使用前收窄。完整字段契约见 `src/api/scenario-iframe.ts`。

## 标注对象身份与模型关系

`reviewAction` 表示人工结果与模型的关系，与本次是否新增数据库记录无关。新增记录必须携带请求内唯一 frontId，更新已有人工记录使用 id。

- ADD：独立人工标注，originObjectId 为空；已有人工 ADD 编辑后仍是 ADD。
- MODIFY：人工覆盖模型，originObjectId 必须指向模型 ID；首次修改模型不能把模型 ID 当作人工记录 id。
- DELETE：人工删除模型的覆盖记录，originObjectId 必填，classAttributes 为 null。

ADD、MODIFY 需要 name、labelId、classAttributes。未编辑模型不进入人工保存快照；删除纯人工数据直接从快照省略。各分区遵循同一对象约束，草稿中的未完成表单由面板单独维护。

## 请求错误

原生 Fetch 沿用 Cookie 与构建时 API 地址，无 Axios 动态拦截器注册接口。HTTP 400 交业务码校验，其他 HTTP/网络失败抛 SdkHttpError，取消使用 ERR_CANCELED。调用方负责提示和登录处理，请求层不弹窗、不跳转。

::: warning 本站演示边界
完整 Demo 只调用 collectData，审核只展示参数，不执行 client.api 或便捷写入方法。收集成功不等于持久化成功。
:::
