<script setup>
import ScenarioDemo from './examples/ScenarioDemo.vue'
</script>

# 场景侧 Demo

只操作场景业务，不创建平台 iframe。每次行为记录通信或 console 参数；列表下展示平台预期监听入口和载荷。收集无参与者时返回空数组，不伪造真实回执。

<ClientOnly><ScenarioDemo variant="scene" /></ClientOnly>
