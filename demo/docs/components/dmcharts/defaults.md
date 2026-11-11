# 默认配置

默认值按类型拆在 `src/components/Charts/option/`。`base.ts` 提供全图共享项和直角坐标系坐标轴，`line.ts`、`bar.ts`、`pie.ts` 提供类型默认项，`index.ts` 的 `mergeChartOption` 负责合并。

合并使用 lodash `merge`，写入新的空对象，不修改模块里的默认配置，也不把坐标轴等默认字段回写到业务 option。业务对象里的同名叶子字段覆盖默认值；业务只改对象的一部分时，未写的字段仍保留默认值。例如只改 `legend.textStyle.color` 时，图例的富文本和内边距还在。

下面的对象与源码一致。标注为函数的字段不能在 [Demo 调试](./demo.md) 的 JSON 里书写，仍会由组件在运行时补上，除非业务用 JSON 能表达的值覆盖它们。

## 全局默认配置

`baseOption` 作用于所有图表。

```ts
const baseOption = {
  grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
  legend: {
    orient: "horizontal",
    icon: "circle",
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 20,
    itemStyle: { borderWidth: 0 },
    // 右侧比 ECharts 默认 5px 多 3px，与 grid.right 的 8px 对齐。
    padding: [5, 8, 5, 5],
    formatter: formatCenteredLegendLabel,
    textStyle: {
      color: "#667085",
      fontSize: 12,
      rich: {
        name: {
          // 约下移 1.5px，抵消微软雅黑字形偏上。
          padding: [3, 0, 0, 0],
          color: "inherit",
        },
      },
    },
  },
  tooltip: {
    backgroundColor: "rgb(0 0 0 / 65%)",
    borderWidth: 0,
    textStyle: { color: "#fff" },
  },
  animation: false,
};
```

`formatCenteredLegendLabel` 把图例名包成 `{name|图例名}`。色块与文字共用这一套富文本后才能垂直对齐。业务自己传入 `legend.formatter` 时，以业务函数为准。业务未传 `legend` 时，合并前会删掉整段默认图例。

图例 `padding` 为 `[5, 8, 5, 5]`。右侧多出的 3px 用来和 `grid.right: 8` 对齐，使右对齐图例的文字右边缘落在 X 轴末端。只改某一侧时，其余侧仍用这里的值。

提示框是半透明黑底、白字、无边框。动画默认关闭。

### 坐标轴

`axisOption` 不是单独的一层合并。折线图和柱状图的顶层默认配置会展开它；饼图不使用。

```ts
const axisOption = {
  xAxis: {
    type: "category",
    axisTick: { show: false },
    axisLabel: { color: "#bfbfbf", fontSize: 12 },
    axisLine: { lineStyle: { color: "#d9d9d9" } },
  },
  yAxis: {
    type: "value",
    axisTick: { show: false },
    axisLabel: { color: "#bfbfbf", fontSize: 12 },
    axisLine: { show: false },
    splitLine: { lineStyle: { type: "dashed" } },
    max: resolveValueAxisMax,
  },
};
```

`resolveValueAxisMax` 在数据最大值不是有限数，或最大值小于等于 0 时返回 `5`。默认约 5 段刻度会画出 0 到 5 共 6 条横向分割线，避免全 0 或空序列挤成一条线。存在正数时返回 `null`，ECharts 继续自动计算最大值。业务传入数字 `yAxis.max` 时覆盖该函数。

类别轴不显示刻度，数值轴不显示轴线，分割线为虚线。

## 折线图默认配置

顶层 `lineOption` 在全局配置之后合并，把提示框触发方式改为轴触发，并带上上一节的坐标轴。

```ts
const lineOption = {
  tooltip: { trigger: "axis" },
  ...axisOption,
};
```

每条 `type: "line"` 的 series 再合并：

```ts
const lineSeriesOption = {
  symbolSize: 8,
  lineStyle: { width: 2, color: "#2f66d8" },
  itemStyle: { color: "#2f66d8" },
};
```

未单独写颜色的折线会使用同一套蓝色。多条折线需要业务按 series 覆盖 `lineStyle.color` 和 `itemStyle.color`，或使用顶层 `color`。业务字段覆盖同名默认值，未写的线宽和点大小仍保留。

## 柱状图默认配置

顶层 `barOption` 与折线图一样，使用轴触发的提示框和 `axisOption`。

```ts
const barOption = {
  tooltip: { trigger: "axis" },
  ...axisOption,
};
```

每条 `type: "bar"` 的 series 再合并：

```ts
const barSeriesOption = {
  barWidth: 28,
  barMinHeight: 1,
};
```

`barMinHeight: 1` 保证数值为 0，或按当前坐标比例算出的柱高不足 1px 时，仍画出 1px 占位柱。`null` 等空值不补柱。业务传入 `barMinHeight` 时覆盖该值。堆叠柱的每一层都走同一套系列默认值，不会只有第一层带柱宽。

柱状图不默认写死填充色，未指定颜色时使用 ECharts 调色板。按月等较窄类目时，业务可把 `barWidth` 改小。

## 饼图默认配置

饼图不展开坐标轴。顶层只把提示框从全局配置能继承到的触发方式改成按扇区触发。

```ts
const pieOption = {
  tooltip: { trigger: "item" },
};
```

若不覆盖，饼图会沿用 `baseOption` 里未声明 `trigger` 的提示框，悬停行为不符合扇区图。业务再传 `tooltip` 的其他字段时，与这一层深度合并。

每条 `type: "pie"` 的 series 再合并：

```ts
const pieSeriesOption = {
  radius: ["60%", "80%"],
  center: ["50%", "50%"],
  avoidLabelOverlap: false,
  silent: false,
  label: {
    show: true,
    position: "center",
    rich: {
      total: {
        fontSize: 24,
        fontWeight: 600,
        color: "rgb(0 0 0 / 88%)",
        lineHeight: 32,
      },
      caption: {
        fontSize: 12,
        color: "#98a2b3",
        lineHeight: 20,
      },
    },
  },
  labelLine: { show: false },
  emphasis: {
    scale: false,
    label: { show: true },
  },
};
```

默认图形是圆环，不是实心饼。圆心文案由业务传入 `label.formatter`，默认配置故意不包含 `formatter`。常用写法是富文本 `{total|总数}\n{caption|说明}`，样式来自上面的 `label.rich`。业务只写 `formatter` 时，位置、显隐和富文本样式仍保留。

引导线默认关闭，高亮时不放大扇区，高亮时仍显示圆心标签。需要外侧标签或点击放大时，由业务覆盖 `label`、`labelLine` 或 `emphasis`。
