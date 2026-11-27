<script setup>
import PlatformDemo from '../examples/PlatformDemo.vue'
</script>

# 平台侧 Demo

通过 Demo 标签面板与属性面板演练消息收发，下方分别展示场景收到与发送的消息。本站使用隔离协议演练 UI，不连接业务页面或后端；预设参数仅为演示结构，真实业务字段由接入方提供。

<ClientOnly><PlatformDemo /></ClientOnly>

具身审核真实接口联调见[具身审核接入](../quality.md#具身智能审核面板)：依次验证草稿回填、更新、新增、目标索引、删除通知和保存后刷新；此隔离演练不调用业务接口。
