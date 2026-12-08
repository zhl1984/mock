<script setup>
import PanelCatalog from '../examples/PanelCatalog.vue'
</script>

# 已支持的面板

以下为当前源码注册的面板。选择类型及具体平台后，查看其出站消息、入站消息、载荷和收集用途。系统协议与业务消息分别列出，通信身份不等于独立业务页面。

每条发送消息均列出 `source`（发送方）、`target`（接收方）和 `payload`。`target: scenario` 交场景处理；`target: object` 等平台身份由 SDK 经场景中继至对应面板。

<ClientOnly><PanelCatalog /></ClientOnly>

公共质检历史面板的查询与审核记录加载图标在列表可用区域水平、垂直居中，首次整面板加载沿用统一加载组件。接入参数和消息契约不变；联调时延迟历史请求，检查普通与 compact 模式下搜索、分页等待及调整面板高度后的居中效果。

平台演示采用隔离的协议演练，不复制需鉴权的真实业务页面。具体业务校验与 API 请求仍由原 layout 维护。

### 动作结束位置校验与截断联调

`actionProperties` 在结束时间或帧数失焦、回车、快捷设置后校验，合法才经既有 `PLATFORM_PROPERTY_FORM_SYNC` 同步给 `actions`。秒模式手动输入最多三位小数，失焦补足三位，超过视频时长时自动限制为视频时长；尚未收到视频元信息时无法限制上界。非法结束位置不通过标签或属性编辑旁路同步；提交收集返回本地错误，暂存不校验并保存最后已同步快照。消息字段保持不变。

给定秒模式片段 `[0, 2]`、`[3, 4]`、`[5, 8]`，将首段结束改为 6：同步后的列表为 `[0, 6]`、`[6.001, 8]`；中间段删除，剩余后段待确认。帧模式按结束帧 +1 调整后段开始帧，传输和保存仍使用精确秒数。移位后起点不早于终点时删除该段，早于当前片段或不重叠的项保持不变。

联调依次检查：结束不晚于开始、超时长、超总帧数或非整数帧不发送；修改属性也不泄漏非法区间；暂存仍返回旧快照，提交给出错误；修正后立即同步并截断，重复失焦不再次截断。完整覆盖模型片段时保存输出既有人工 DELETE 覆盖，人工片段删除则从快照省略。

### 道路点云对象属性联调

道路审核列表的时间、审核人和批注正文使用 13px，审核状态使用常规字重。失去批注编辑权限时，正文、批注类型和保存按钮同时禁用。

点云工作台右栏的审核记录使用 `road/pc-qc-history`。面板发送 `QUALITY_PANEL_READY` 后，宿主向 `qc-history` 发送 `QUALITY_SESSION_SYNC`。从标注或返修任务进入时，只有来源标注任务 ID 也可以查看记录。以下为收到就绪消息后的只读联调示例：

```ts
client.post(
  "QUALITY_SESSION_SYNC",
  {
    sessionId, // 宿主在打开当前面板时生成
    taskId: String(annotationTaskId),
    itemId: String(itemId),
    itemName,
    qualityTaskId: "",
    dataSource: "real",
    canCreate: false,
    target: { scope: "SAMPLE", itemId: String(itemId) },
  },
  { target: "qc-history" },
);
```

用同一样本分别从标注和质检入口打开审核栏。标注入口应以来源任务和样本查询记录，只提供浏览、搜索和定位。点击当前或归档对象问题均定位并打开对象详情，归档问题保持只读。质检入口传实际 `qualityTaskId`，在“审核批注”中可打开样本批注，在已保存对象的详情底部可填写对象批注。关闭样本弹窗后，从标题图标或当前审核记录重开应复用同一 iframe，并以新的会话 ID 回填当前问题。切换样本后再打开，应加载新样本的批注。

点云工作台可在首次打开后检查 iframe 文档请求：关闭表单，再从当前审核记录打开同一条批注，弹窗或属性面板应复用原文档。取消的正文不应回显，已保存的正文和批注类型应正确回填。

`road/pc`（label）收到宿主 `ROAD_PANEL_SYNC` 后，点击对象行只发送 `ROAD_PANEL_INTENT` 的 `select-object`；对象区“编辑属性”独立发送 `open-object-properties`。宿主不能因普通选择或新建标注自动展开属性浮窗；显式打开后仍复用 `road/pc-property` 及既有属性快照、字段更新和保存协议。查看和质检模式可打开查看，编辑权限仍取宿主限制。

嵌入式 `road/pc` 点击标题栏关闭按钮时，向场景宿主发送无载荷的 `LABEL_PANEL_CLOSE`。宿主收到后收起对象栏，保留 iframe 及当前搜索和展开状态。

`ROAD_PANEL_SYNC.objects[].sourceType` 可为 `MODEL` 或 `HUMAN`。道路对象行对应显示「AI」或「人工」，省略时显示「人工」。

`open-object-properties` 只属于 road 的动作类型与事件扩展，公共 common 面板默认不发送该意图；其他工作台继续使用各自原有的属性入口和协议。

两类意图均携带当前快照的 `{ taskId, itemId, frameId, revision }`，不得复用已过期的上下文。宿主先验证上下文及目标对象，再选择目标并展开详情；未知对象或过期消息直接拒绝，不创建替代对象。联调示例中 `context` 和 `objectId` 必须取当前宿主确认快照：

```ts
// 普通选择只同步高亮及当前对象，不展开详情。
const selectIntent = {
  context: { ...snapshot.context },
  action: { type: "select-object", objectId },
};
// 仅显式编辑属性请求展开，保持与选择动作分离。
const propertyIntent = {
  context: { ...snapshot.context },
  action: { type: "open-object-properties", objectId },
};
```

验证顺序：选择对象与连续建框不弹窗；点击另一对象的编辑属性打开对应详情；关闭后再次选择不重开；只读可查看；切帧后的旧意图不生效。全局标签与检验结果定位沿用既有显式入口。

医疗 `health/label-panel` 向宿主 fe-health 发送 `LABEL_CATALOG`，载荷为 `{ labels: [{ id, name }] }`。面板在发送前仅保留配置中 `labelType === "NORMAL"` 的项，并保持原顺序；GLOBAL、ACTION_SEGMENT 及缺失或未知类型不发送。联调时可使用混合类型标签配置，确认宿主的类型选项仅含普通标签；没有普通标签时收到 `{ labels: [] }`。

整段语义和操作片段面板收到有效 `SCENARIO_DATA_INIT` 前持续显示 loading，切换样本重新等待；不会提前显示空态或可编辑表单。初次标注也需要显式发送 `null`，非法载荷不会结束等待。面板仍正常发送 READY，请场景收到后及时初始化。

### 2D 标注对象面板联调

在浅色和深色主题下打开 `2d/label-panel`，确认右上、右下为直角并与宿主右侧工具栏贴合，左侧保留原圆角。检查 `LABEL_PANEL_INITIALIZE` 是否携带当前用户的 `userId`。宿主核对任务和样本后仍按原时序返回 `LABEL_PANEL_DATA`。

### 整段语义面板联调

整段语义 `global-label-panel`（label）加载配置成功后发出 PLATFORM_READY，场景通过 SCENARIO_DATA_INIT 初始化。payload 直接传 null（初次标注，采用配置默认值）或历史 GLOBAL 数组，例如 `[{ "labelId": 1, "name": "环境", "labelAttributes": { "7": "室内" } }]`，ID 使用真实配置值。[] 清空全部属性，数组缺失的分组也清空。未收到有效初始化前收集返回失败；初始化后 annotation-draft 和 annotation-submit 均返回原有 `{ GLOBAL }`，暂存允许未完成，提交校验各组动态属性并展示字段错误；失败返回 valid=false 与 errors，字段路径为 GLOBAL.<labelId>.<attributeId>，保存由场景执行。切样本重新发出就绪通知。本次仅该面板采用新事件，其他面板按下方真实契约联调。

### 标注对象 label 面板联调

入口 `/scenario-iframe/embodied/:taskId/:itemId?layoutId=annotation-objects-panel`，通信身份 `label`。这是对象卡片面板，顶部只展示 NORMAL 标签；整段语义也使用 label 身份，因此初始化和对象状态应定向对应 iframe，避免给不同布局发送错误载荷。

#### 接入流程

1. 面板加载 NORMAL 标签配置、注册订阅后发送 `PLATFORM_READY`（target=scenario）。
2. 面板自行查询 FRAME，通过 `PLATFORM_STATE_CHANGE` 发送 `{ annotations: FRAME数组 }` 给场景，数组内容原样保留；场景发送当前片段 state。
3. 点击对象标签发出一次 `PLATFORM_ANNOTATION_TOOL_CLICK { labelId, tool }`，tool 直接取该标签 `toolBinding.toolCode`。当前仅支持一个矩形工具绑定；未配置时按钮禁用。按钮保持激活直到收到场景 `ANNOTATIONS_SYNC` 的 `add`，或场景向 `annotations` 发送 `SCENARIO_DRAW_CANCEL`。场景负责启用工具、绘图、生成唯一名称，并在拒绝或取消绘制时发送取消消息。
4. 场景使用 `syncAnnotations({ action, annotation: 对象 })` 发送单个对象的增删改。面板按对象 id 更新，保留本地尚未保存的业务属性。
5. 名称、标签或关联修改发 `PLATFORM_ANNOTATION_SYNC { action: "update", annotationId, annotation }`，场景根据标注身份更新名称、标签、颜色及 trackId，不覆盖几何。关联变更逐条发送 trackId 实际变化的对象（包括根和被重定向的成员）；属性独立编辑并在收集时组装。
6. 删除二次确认后发 `ANNOTATION_REMOVE { annotationIds }`，场景删除后发送 `{ action: "delete", annotation: { id } }`。

业务对象包含 `annotations: []`，当前一对象一绘图；绘图只能归属一个对象。卡片按对象而非框渲染，文案修改/删除会覆盖其全部子标注。本次不定义多个绘图的后端几何格式；frontObject 由场景提供，面板不解析、不改坐标。

#### 初始化与片段范围

提交失败提示区分操作片段待确认、动作标签缺失及时间范围无效，并携带片段字段路径。标注对象校验提示附带对象名称或稳定身份；数据未就绪提示明确所属面板，不再统一概括为场景加载失败。

工具按钮不按当前时间或激活片段禁用；无时间、无激活片段及越界时仍发送 `PLATFORM_ANNOTATION_TOOL_CLICK { labelId, tool }`，由场景校验绘图条件。初始化、模式权限和工具绑定限制继续生效，对象列表仍按片段范围筛选。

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
    },
    // 绘制协议由实际场景定义，下面只演示原样携带，不规定坐标字段。
    frameId: 6,
    classAttributes: { frontObject: { time: 0.2 } },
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
    },
    frameId: 36,
    classAttributes: { frontObject: { time: 1.2 } },
  },
];

// 初始化由平台查询，通过 PLATFORM_STATE_CHANGE 返回 { annotations: FRAME数组 }。

scene.post(
  "SCENARIO_STATE_CHANGE",
  {
    segmentId: "segment-1",
    segmentList: [{ id: "segment-1", start: 0, end: 1 }],
  },
  { target: "label" },
);

// 场景新增或更新直接发送对象，删除只需 { id }。
scene.syncAnnotations({ action: "add", annotation: objects[0] });
```

此时只展示时间 0.2 秒的“商品 1”，但仍可以关联其他帧的“商品 2”。筛选使用 `classAttributes.frontObject.time` 的秒数闭区间 `[start, end]`；没有激活片段或范围未完成时不显示卡片。帧号读取 对象顶层 `frameId`，不从 frontObject 或帧率推算。初始化 FRAME 分组可补充缺失的帧号，时间仍必须显式提供。

#### 表单和关联

面板铺满宿主容器，外侧保留 8px 间距；对象卡片和表单随容器宽度伸缩，超出高度统一纵向滚动。当前片段没有对象时，在剩余区域水平、垂直居中展示空状态图标及文案“当前片段无画面对象。请选择对象标签，在画面中绘框生成记录。”。

名称在全样本全部帧中校验必填和唯一，失焦后合法才同步场景；暂存允许不完整名称，提交拒绝重复。切换卡片标签保持名称、帧时间和几何，清空关联和旧标签属性，不带入默认值。

关联是单向根引用：B 选 A 后，只有 B 显示 A，A 保持未选择；C 的候选里只有 A，没有 B。A 再选 X，所有原先指向 A 的成员统一指向 X，不保留中间链或产生互选。候选只含更早帧同标签根对象，同帧实体冲突继续禁止。普通成员改关联或取消只移动自身。

候选从实际根对象中按帧号排序并用游标累积，同标签且严格早于当前帧才进入下拉。只计算当前片段可见对象，不遍历空白帧或依赖片段先后。根对象也可以有 trackId，不能直接过滤所有带 trackId 的对象。

选择关联仅深拷贝一次当前对象的属性表单值，不复制名称、帧号、标签、关联、时间或几何；后续属性独立。根重定向时后续成员仅更新关联，不覆盖它们的属性。trackId 标识实体分组，方向保存在 `classAttributes.frontObject.relationRootId`，根为 null、成员为根对象身份；旧数据只有 trackId 时以最早帧为根。几何和其他 frontObject 字段仍原样保留。

```js
// B 关联 A 后的保存结构（其余属性和几何省略）：
// A: { trackId: "entity-1", classAttributes: { frontObject: { relationRootId: null } } }
// B: { trackId: "entity-1", classAttributes: { frontObject: { relationRootId: "A" } } }
// A 关联 X 后，A、B 的 relationRootId 均变为 X，X 自身仍为 null。
```

annotation/re 模式可编辑；qc/readonly 禁用所有表单、绘图和删除。未收到有效初始化前持续 loading；配置失败允许重试。切样本清空缓存、初始化基准和确认窗口。

#### 收集结果

面板参与 `annotation-draft`、`annotation-submit`，返回 `{ FRAME: [{ frameId, objects }] }`，保存范围始终包含全部帧，不局限于当前片段。提交检查名称、标签、元信息、同帧轨迹和属性必填约束；暂存允许草稿，但缺失帧归属会返回失败，防止静默漏存。

新增人工对象仅提交 frontId，不把场景临时 ID 当接口 id；已有人工保留 id。未改模型不写入人工快照，编辑模型生成 MODIFY + originObjectId；删除模型生成 DELETE + originObjectId + classAttributes:null，删除人工直接省略。绘制信息使用最新场景快照，表单信息使用面板缓存。初始化基准和实时绘图分开保存，用来识别这些差异。

### 操作片段 object 面板联调

标注对象卡片的帧号点击发送 `PLATFORM_FRAME_LOCATE { frameId }`（target=scenario）。frameId 为 1 基正整数，未知帧不发消息；定位在只读和质检模式同样可用，不修改标注。场景在 scenario.js 的 onFrameLocate 分支执行播放器跳帧，测试 Viewer 用已配置的视频帧率换算并回显位置。

当前 state 使用 `segmentList`，表单同步使用 `PLATFORM_PROPERTY_FORM_SYNC`。删除由 property 发 `PLATFORM_PROPERTY_DELETE`（target=actions，无载荷），actions 删除激活项并发送 `{ segmentId: null, segmentList }` 给场景。场景广播 `SCENARIO_CURRENT_TIME { type: "time" | "fps", time, fps }`，fps 为当前 1 基帧号；旧 `{ time }` 兼容秒模式。结束定位使用最新位置，开始只读，不再发送取时请求。

两个面板 READY 后，场景主动广播 `SCENARIO_VIDEO_METADATA { duration, totalFrameCount, avgFps }`，视频异步就绪时也补发。属性 READY 经 actions 转达场景；avgFps 直接使用场景归一后的帧率。帧模式以 `round(time * avgFps) + 1` 钳制到 `[1, totalFrameCount]`，反向以 `(frame - 1) / avgFps` 换算且不超过总时长。开始帧只读，结束帧为范围内正整数并晚于开始帧，列表显示 `1-5 f`；元信息缺失禁止帧编辑、定位和确认。状态及保存始终使用秒数，保留逐帧换算精度。完整接入示例见[测试工作台视频元信息与帧模式](../workbench.md#视频元信息与帧模式)。

片段 id 和激活 segmentId 支持 `number | string | null`，例如前端生成 `"draft-1"`；保持原类型匹配，不将数字和字符串互相转换。null 表示尚未分配身份或未激活。

编辑中的 state 和表单允许未完成值（如 null 时间与状态），同步不执行时间范围和精度校验；暂存保留草稿，确认与提交阶段校验完整性。激活 ID 可先于条目到达，后续 state 补齐列表。

两个片段面板的空状态均展示 Empty 图标，图文在内容区域水平居中、垂直略偏上。

没有激活片段时，object 以 PLATFORM_PROPERTY_FORM_SYNC 的 `null` 载荷清空 property，显示“暂无操作片段，请新建片段开始标注。”，隐藏表单和完成按钮。已激活但 labelId 为 null 时仍展示表单，不能按标签是否选中判断空状态。

完整 ActionForm 包含 `labelName: string`：未选标签时为 `""`，选择时取标签配置名称，随 PLATFORM_PROPERTY_FORM_SYNC 和收集结果保留。平台发往场景的 segmentList 每项固定携带 labelName，初始化、属性编辑及删除后的列表同步均保留；仅名称变化也同步。同标签的旧场景回传省略名称时保留平台缓存。

object 发 PLATFORM_READY 给 scenario 后，场景分别发送接口初始化和概要 state。property 发 PLATFORM_READY 给 object，以 PLATFORM_PROPERTY_FORM_SYNC 双向同步完整表单。属性按片段 ID 独立缓存，切换和相同 state 回传不会丢失；只有概要改变才通知场景。

#### 初始化与保存格式

`SCENARIO_DATA_INIT`（source=scenario，target=object）传 `null` 表示初次标注，或传如下接口结果。它建立历史快照，不替代 `SCENARIO_STATE_CHANGE`；两类消息先后到达均可。历史片段的场景 ID 必须沿用接口 ID，新片段也必须有稳定 ID。

```json
{
  "SEGMENT": [
    {
      "id": 1,
      "name": "拿起水杯",
      "labelId": 501,
      "labelAttributes": { "5011": "LEFT" },
      "source": "HUMAN",
      "reviewAction": "ADD",
      "classAttributes": {
        "modelObject": null,
        "frontObject": {
          "type": "TIME_INTERVAL",
          "startSeconds": 0,
          "endSeconds": 1.999,
          "confirmationStatus": "CONFIRMED"
        }
      }
    }
  ]
}
```

随后发送 `SCENARIO_STATE_CHANGE { segmentId: 1, segmentList: [{ id: 1, labelId: 501, start: 0, end: 1.999, status: "confirmed" }] }`。初始化恢复名称与属性，state 只维护概要和激活项；不要把接口对象作为 state 传递。

`annotation-draft`、`annotation-submit` 均返回 `{ SEGMENT }`，要求初始化和 state 就绪；提交还要求全部片段已确认且时间、标签完整。独立人工结果使用 ADD，已有人工 ADD 编辑后仍保留 ADD 和 id；覆盖模型使用 MODIFY 和 originObjectId。未编辑模型不写入人工快照，首次编辑模型生成不带模型主键的人工 MODIFY。删除 HUMAN 片段时从快照省略；删除 MODEL 片段时新增 `{ source: "HUMAN", reviewAction: "DELETE", originObjectId: 原模型ID, classAttributes: null }`。新增人工记录携带唯一 frontId，更新已有人工记录使用 id；reviewAction 不表示数据库新增或更新。frontObject 使用 CONFIRMED/PENDING/null 表达确认状态，暂存允许空值。切样本清空快照、缓存和概要。

### 按实际帧号累积关联候选

标注对象面板按实际帧号升序展示，同帧保持原顺序，未知帧排最后。候选只允许同标签且严格早于当前对象帧号的根对象。将实际存在的根对象排序，以游标逐步加入 labelId 候选池，只为当前片段可见对象生成下拉选项；不遍历空白帧，不按片段顺序推断先后。新增、删除、关联、标签、帧号或时间变化后更新缓存，普通属性、名称及坐标变化不重算候选。已有历史方向保留，不因候选过滤而改写数据；新选择由同一规则校验并保留同帧实体冲突检查。
