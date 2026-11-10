<script setup>
import PanelCatalog from '../examples/PanelCatalog.vue'
</script>

# 已支持的面板

以下为当前源码注册的面板。选择类型及具体平台后，查看其出站消息、入站消息、载荷和收集用途。系统协议与业务消息分别列出，通信身份不等于独立业务页面。

每条发送消息均列出 `source`（发送方）、`target`（接收方）和 `payload`。`target: scenario` 交场景处理；`target: object` 等平台身份由 SDK 经场景中继至对应面板。

<ClientOnly><PanelCatalog /></ClientOnly>

平台演示采用隔离的协议演练，不复制需鉴权的真实业务页面。具体业务校验与 API 请求仍由原 layout 维护。

### 操作片段 object 面板联调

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
