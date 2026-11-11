<script setup>
import PanelCatalog from '../examples/PanelCatalog.vue'
</script>

# 已支持的面板

以下为当前源码注册的面板。选择类型及具体平台后，查看其出站消息、入站消息、载荷和收集用途。系统协议与业务消息分别列出，通信身份不等于独立业务页面。

每条发送消息均列出 `source`（发送方）、`target`（接收方）和 `payload`。`target: scenario` 交场景处理；`target: object` 等平台身份由 SDK 经场景中继至对应面板。

<ClientOnly><PanelCatalog /></ClientOnly>

平台演示采用隔离的协议演练，不复制需鉴权的真实业务页面。具体业务校验与 API 请求仍由原 layout 维护。

### 整段语义面板联调

整段语义 `global-label-panel`（label）加载配置成功后发出 PLATFORM_READY，场景通过 SCENARIO_DATA_INIT 初始化。payload 直接传 null（初次标注，采用配置默认值）或历史 globalLabelAttributes 数组，例如 `[{ "labelId": 1, "name": "环境", "labelAttributes": { "7": "室内" } }]`，ID 使用真实配置值。[] 清空全部属性，数组缺失的分组也清空。未收到有效初始化前收集返回失败；初始化后 annotation-draft 和 annotation-submit 均返回原有 `{ frames: [], globalLabelAttributes }`，不新增提交必填校验，保存由场景执行。切样本重新发出就绪通知。本次仅该面板采用新事件，其他面板按下方真实契约联调。

### 操作片段 object 面板联调

片段 id 和激活 segmentId 支持 `number | string | null`，例如前端生成 `"draft-1"`；保持原类型匹配，不将数字和字符串互相转换。null 表示尚未分配身份或未激活。

编辑中的 state 和表单允许未完成值（如 null 时间与状态），同步不执行时间范围和精度校验；暂存保留草稿，确认与提交阶段校验完整性。激活 ID 可先于条目到达，后续 state 补齐列表。

两个片段面板的空状态均展示 Empty 图标，图文在内容区域水平居中、垂直略偏上。

没有激活片段时，object 以 PLATFORM_FORM_SYNC 的 `null` 载荷清空 property，显示“暂无操作片段，请新建片段开始标注。”，隐藏表单和完成按钮。已激活但 labelId 为 null 时仍展示表单，不能按标签是否选中判断空状态。

完整 ActionForm 包含 `labelName: string`：未选标签时为 `""`，选择时取标签配置名称，随 PLATFORM_FORM_SYNC 和收集结果保留。旧消息缺失名称按空字符串处理；场景概要 state 不新增该字段。

当前片段链路使用 SCENARIO*STATE_CHANGE 初始化及更新 object，例如 `{"segmentId":1,"segments":[{"id":1,"labelId":null,"start":0,"end":1,"status":"pending"}]}`。object 发 PLATFORM_READY 给 scenario；点击发送 PLATFORM_STATE_CHANGE，等待场景下发确认。property 发 PLATFORM_READY 给 object，再以 PLATFORM_FORM_SYNC 双向同步完整表单。纯动态属性仅 object 保存，概要改变才同步场景；回传相同概要不重复重置属性面板。暂存与提交由 object 收集 `{ segments }`，提交要求全部 confirmed。以下旧 ACTION*\* 示例不再用于这两个面板；以目录中的当前契约为准。

加载 object 的 `action-segments-panel` 与 property 的 `action-property-panel`，向 object 发送 ACTION_SEGMENTS_SYNC，示例如下。

```json
{
  "items": [
    {
      "id": 1,
      "name": "定位商品",
      "labelId": null,
      "start": 0,
      "end": 0.8,
      "status": "pending",
      "values": {}
    },
    {
      "id": 2,
      "name": "",
      "labelId": null,
      "start": 0.801,
      "end": 1.601,
      "status": "pending",
      "values": {}
    }
  ],
  "activeId": null
}
```

labelId 替换为真实配置 ID，null 显示未选择动作标签。无 activeId 不默认激活；切换通过 ACTION_SEGMENT_ID_CHANGE 协调，完整属性通过 ACTION_PROPERTY_FORM_SYNC 同步，概要使用 ACTION_SEGMENT_CHANGE。READY 补发当前完整表单，无激活项补发空表单。以上是当前运行时名称，不因教程推荐名称而自动迁移。
