---
outline: false
---

<script setup>
import { defineAsyncComponent } from "vue";

// 图表依赖浏览器画布，异步加载可避免文档 SSR 阶段执行 echarts。
const ChartPlayground = defineAsyncComponent(() =>
  import("./examples/ChartPlayground.vue"),
);
</script>

# Demo 调试

调试页渲染的是管理平台里的 `DmCharts`。选择折线、柱状或饼图后，编辑器载入该类型的一份业务 option，图表立即按这份数据和组件默认配置重绘。

编辑器里的修改不会实时生效。点击保存后，文本必须是 JSON 对象，组件才会换成新的 option 引用并重绘。JSON 不合法，或顶层不是对象时，当前图表保持不变，按钮旁显示原因。切换图表类型会丢弃尚未保存的编辑，并恢复该类型的默认数据。编辑框与图表外框上下对齐。「全屏」展开编辑器，Esc 或「退出全屏」返回；全屏状态下保存成功会自动退出全屏，JSON 不合法时留在全屏。

这里的默认数据是调试样本，不是组件内部的 `baseOption` / `lineOption`。样本只包含 JSON 能表达的字段。图例垂直对齐、数值轴全 0 时的最大值、折线颜色和线宽、柱宽与 1px 占位柱、圆环半径和圆心标签样式，来自[默认配置](./defaults.md)，保存后仍会合并进来。

柱状图样本含一个 `0`，用于查看占位柱。折线图和柱状图样本写了 `grid.top`，给顶部图例留出位置；组件自己的 `grid.top` 仍是 8。饼图样本没有 `label.formatter`，圆心默认只显示 ECharts 自己的标签；需要总数和说明时，可在 JSON 里加上字符串形式的 `formatter`。

函数字段不能写进编辑器。若要用数字覆盖纵轴最大值，直接在 JSON 中写 `yAxis.max`。

<ClientOnly>
  <ChartPlayground />
</ClientOnly>
