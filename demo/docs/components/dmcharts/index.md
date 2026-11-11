# 引言

`DmCharts` 是管理平台里的通用 ECharts 容器，源码在 `src/components/Charts/index.vue`。它负责创建实例、合并默认配置、替换 option、绑定事件、跟随容器尺寸重绘，并在卸载时释放实例。业务页只组装自己的 `option` 和事件回调。

组件内部全量引入 `echarts`，同一套容器可以画折线、柱状和饼图。不使用 `vue-echarts`。组件不声明 `name`，因此不会被 `components` 目录的全局注册打进主包，页面需要显式导入。

适合经营看板、项目总览、项目详情等需要随 Tab、`keep-alive` 或侧栏折叠重新计算尺寸的统计图。组件不请求接口，也不关心具体业务字段。

## 使用方式

父元素决定图表区域的宽高。根节点会铺满父级；父级没有高度时画布高度为 0。

```vue
<script setup lang="ts">
import { computed } from "vue";
import DmCharts from "@/components/Charts/index.vue";

const option = computed(() => ({
  legend: { data: ["产量"], top: 0, right: 0 },
  grid: { top: 36 },
  xAxis: { data: ["周一", "周二", "周三"] },
  series: [{ type: "line", name: "产量", data: [12, 18, 15] }],
}));
</script>

<template>
  <div class="chart-box">
    <DmCharts :option="option" />
  </div>
</template>

<style scoped>
.chart-box {
  height: 320px;
}
</style>
```

`option` 只在引用变化时更新。就地修改 `series[0].data` 不会重绘，需要让 `computed` 或赋值产生新对象。组件先合并默认配置，再对合并结果执行 `setOption(option, { notMerge: true })`，用整份配置替换旧图。

合并顺序：

1. 复制 `baseOption`。业务没有传 `legend` 时去掉默认图例，避免空配置被补上一行图例。
2. 读取第一个带 `type` 的 series。类型为 `line`、`bar` 或 `pie` 时，再合并该类型的顶层默认配置。
3. 合并业务 `option`。同名字段以业务值为准。
4. 按每一条 series 自己的 `type` 合并系列默认值。系列默认值不放在顶层 `series` 数组里，这样堆叠柱的后续系列也会带上柱宽和最小高度。

没有 series、没有 `type`，或 `type` 尚未登记时，只做第 1 步和第 3 步。折线和柱状混用时，顶层坐标轴按第一条带 `type` 的 series 决定，每条 series 仍按自己的类型套系列默认值。

### Props

| 属性        | 类型                 | 默认值     | 说明                                                              |
| ----------- | -------------------- | ---------- | ----------------------------------------------------------------- |
| `option`    | `EChartsOption`      | 必填       | 业务配置。与默认配置合并后整份替换。                              |
| `events`    | `ChartEventHandlers` | —          | 事件名到回调的映射。引用变化时先解绑再绑定。                      |
| `showEmpty` | `boolean`            | `false`    | `true` 时展示空状态，隐藏画布。`false` 时即使数据为空也渲染图表。 |
| `emptyText` | `string`             | `暂无数据` | 空状态文案。未传时使用 `components.charts.empty`。                |

`events` 的 key 只接受 ECharts 图形事件、常用组件事件，以及 `rendered` / `finished`。回调返回 `false` 时与 ECharts 一致，可阻止后续处理。自定义 `registerAction` 事件不在该类型里，需要时通过 `getInstance()` 自行 `on`。

`showEmpty` 从 `true` 切回 `false` 后，组件会在下一帧补一次 `resize`，避免画布在隐藏期间被写成 0。

### 实例方法

`defineExpose` 提供 `getInstance` 和 `resize`。多数页面不需要保存 ECharts 实例，也不需要自己监听窗口尺寸。容器尺寸变化由内部 `ResizeObserver` 处理；从 `display: none` 重新进入视口时由 `IntersectionObserver` 补一次 `resize`。位于 `keep-alive` 中时，停用只断开观察、不销毁实例，再次激活后重绘。组件卸载时解绑事件、断开观察并 `dispose`。

### 相关页面

- [默认配置](./defaults.md)：全局、折线、柱状、饼图的默认项。
- [Demo 调试](./demo.md)：切换类型、编辑 option 并查看合并后的图形。
