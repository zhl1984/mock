<script setup>
import PanelCatalog from '../examples/PanelCatalog.vue'
</script>

# 已支持的面板

以下为当前源码注册的面板。选择类型及具体平台后，查看其出站消息、入站消息、载荷和收集用途。系统协议与业务消息分别列出，通信身份不等于独立业务页面。

每条发送消息均列出 `source`（发送方）、`target`（接收方）和 `payload`。`target: scenario` 交场景处理；`target: object` 等平台身份由 SDK 经场景中继至对应面板。

<ClientOnly><PanelCatalog /></ClientOnly>

平台演示采用隔离的协议演练，不复制需鉴权的真实业务页面。具体业务校验与 API 请求仍由原 layout 维护。
