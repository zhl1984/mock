<script setup>
import PanelCatalog from '../examples/PanelCatalog.vue'
</script>

# 已支持的面板

以下为当前源码注册的面板。选择类型及具体平台后，查看其出站消息、入站消息、载荷和收集用途。系统协议与业务消息分别列出，通信身份不等于独立业务页面。

每条发送消息均列出 `source`（发送方）、`target`（接收方）和 `payload`。`target: scenario` 交场景处理；`target: object` 等平台身份由 SDK 经场景中继至对应面板。

<ClientOnly><PanelCatalog /></ClientOnly>

平台演示采用隔离的协议演练，不复制需鉴权的真实业务页面。具体业务校验与 API 请求仍由原 layout 维护。

整段语义和操作片段面板收到有效 `SCENARIO_DATA_INIT` 前持续显示 loading，切换样本重新等待；不会提前显示空态或可编辑表单。初次标注也需要显式发送 `null`，非法载荷不会结束等待。面板仍正常发送 READY，请场景收到后及时初始化。

### 整段语义面板联调

整段语义 `global-label-panel`（label）加载配置成功后发出 PLATFORM_READY，场景通过 SCENARIO_DATA_INIT 初始化。payload 直接传 null（初次标注，采用配置默认值）或历史 GLOBAL 数组，例如 `[{ "labelId": 1, "name": "环境", "labelAttributes": { "7": "室内" } }]`，ID 使用真实配置值。[] 清空全部属性，数组缺失的分组也清空。未收到有效初始化前收集返回失败；初始化后 annotation-draft 和 annotation-submit 均返回原有 `{ GLOBAL }`，不新增提交必填校验，保存由场景执行。切样本重新发出就绪通知。本次仅该面板采用新事件，其他面板按下方真实契约联调。

### 标注对象 label 面板联调

`embodied/annotation-objects-panel` 展示 NORMAL 对象标签、当前片段内对象卡片和动态属性。绘制数据使用全帧 syncAnnotations，关联按 track 去重，收集返回 FRAME；名称/标签文案变更单独通知场景。完整流程、消息 target、初始化与绘制载荷及保存规则见[标注对象接入示例](./annotation-objects.md)。

### 操作片段 object 面板联调

当前 state 使用 `segmentList`，表单同步使用 `PLATFORM_PROPERTY_FORM_SYNC`。删除由 property 发 `PLATFORM_PROPERTY_DELETE`（target=object，无载荷），object 删除激活项并发送 `{ segmentId: null, segmentList }` 给场景。场景向 property 持续发送 `SCENARIO_CURRENT_TIME { time }`，结束时间定位按钮使用最新时间；开始时间只读，无定位按钮，不再发送取时请求。

片段 id 和激活 segmentId 支持 `number | string | null`，例如前端生成 `"draft-1"`；保持原类型匹配，不将数字和字符串互相转换。null 表示尚未分配身份或未激活。

编辑中的 state 和表单允许未完成值（如 null 时间与状态），同步不执行时间范围和精度校验；暂存保留草稿，确认与提交阶段校验完整性。激活 ID 可先于条目到达，后续 state 补齐列表。

两个片段面板的空状态均展示 Empty 图标，图文在内容区域水平居中、垂直略偏上。

没有激活片段时，object 以 PLATFORM_PROPERTY_FORM_SYNC 的 `null` 载荷清空 property，显示“暂无操作片段，请新建片段开始标注。”，隐藏表单和完成按钮。已激活但 labelId 为 null 时仍展示表单，不能按标签是否选中判断空状态。

完整 ActionForm 包含 `labelName: string`：未选标签时为 `""`，选择时取标签配置名称，随 PLATFORM_PROPERTY_FORM_SYNC 和收集结果保留。旧消息缺失名称按空字符串处理；场景概要 state 不新增该字段。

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
