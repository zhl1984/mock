# 通用 ECharts 组件需求

## 功能目标

提供可跨页面复用的 Vue ECharts 容器，统一处理实例创建、配置更新、事件绑定、尺寸自适应和销毁释放，业务页只负责组装 `option` 与事件回调。

不使用 `vue-echarts`。组件内部全量引入 `echarts`，以同时支持折线、柱状、饼图等多种图表类型。

## 使用场景

- 经营看板趋势图、进度分布图等需要自适应容器尺寸的统计图。
- 项目详情模型迭代准确率折线图。
- 后续业务页在 Tab 切换、`keep-alive` 缓存或侧栏折叠后仍需正确重绘的图表。

## 字段与展示内容

- 默认配置按类型拆在 `option/`：`base`（含 `axisOption`）、`line`、`bar`、`pie`；类型识别与 merge 辅助函数在 `option/index.ts`。
- `option`：业务侧 ECharts 配置。组件先按 `series.type` 识别图表类型，再用 lodash `merge` 按 `baseOption` → 图表特定 option（`line` / `bar` / `pie`）→ 业务 `option` 的顺序合并；再按类型把系列默认值 merge 到每一条 series（折线 `symbolSize` / `lineStyle` / `itemStyle`，柱状 `barWidth` / `barMinHeight`，饼图 `radius` / `center` / `avoidLabelOverlap` / `silent` / `labelLine` / `emphasis` / `label`（不含 `formatter`））。业务字段覆盖同名默认值。引用变化时对合并结果执行 `setOption`，默认整份替换（`notMerge: true`），不做深度监听。无 series、无 type 或未登记类型时只合并 `baseOption` 与业务配置。业务未传 `legend` 时不套用默认图例；传了则带上 `baseOption.legend` 的垂直居中。饼图默认将 tooltip `trigger` 覆盖为 `item`。
- 柱状系列默认左右上角为 4px 圆角，两侧底角为直角。业务可通过 `itemStyle.borderRadius` 覆盖。
- 图例色块与文字垂直居中：公共配置在 `option/base.ts` 的 `baseOption.legend`，折线、柱状、饼图只要展示图例就生效。文字走富文本 `{name|...}`，并用上内边距抵消微软雅黑字形偏上。图例 `padding` 为 `[5, 8, 5, 5]`，右侧比 ECharts 默认的 5px 多 3px，与 `grid.right` 的 8px 对齐，使右对齐图例的文字右边缘落在 X 轴末端。业务只改 `padding` 的某一侧时，未写的一侧仍保留公共值。业务覆盖 `textStyle.color` 时颜色仍生效。业务若自行设置 `legend.formatter`，则以业务 formatter 为准。
- 数值轴在 `axisOption.yAxis.max`：数据全为 0 或没有有效数值时最大值为 5，画出 0 到 5 共 6 条横向分割线。存在正数时返回空值，刻度仍自动计算。业务传入数字 `yAxis.max` 时覆盖该行为。
- 柱状系列默认 `barMinHeight` 为 1。数值为 0，或按当前坐标比例算出的柱高不足 1px 时，仍画出 1px 占位柱。`null` 等空值不补柱。业务传入 `barMinHeight` 时覆盖该默认值。堆叠柱的每一层都使用同一默认值。
- `showEmpty`：可选，默认 `false`。为 `true` 时展示组件内空状态（插图与文案分两行水平居中）；为 `false` 时渲染图表画布，即使业务 `option` 数据为空。
- `emptyText`：可选。空状态文案，默认「暂无数据」（`components.charts.empty`）。
- `events`：可选。key 仅允许 ECharts 图形事件、常用组件事件和 `rendered` / `finished`；value 按事件类别收窄 payload。引用变化时先解绑旧回调再绑定新回调。
- 组件根节点铺满父级宽高，由调用方控制图表区域尺寸。
- 通过 `defineExpose` 暴露 `getInstance` 与 `resize`，避免业务页重复持有实例或自行监听窗口尺寸。

## 交互规则

- `animateOnFirstVisible` 默认开启，可通过 `:animate-on-first-visible="false"` 关闭。开启时，首次绘制等待画布进入视口、尺寸有效且 `showEmpty` 为假，使用最新配置播放 1000ms 原生入场动画。实例创建前 `getInstance()` 返回 `undefined`。启用减少动态效果或浏览器缺少可见性观察支持时直接绘制最终图形。滚回、筛选、刷新和恢复缓存页面均不重播。

- 同一 DOM 节点只创建一次 ECharts 实例：初始化前通过 `getInstanceByDom` 复用未销毁实例。
- 使用 `ResizeObserver` 观察容器尺寸变化并调用 `resize`；尺寸为 0 时跳过，避免隐藏态把画布压成空白。
- 使用 `IntersectionObserver` 在图表重新进入可视区域时补一次 `resize`，覆盖 `display: none` 的 Tab 面板等场景。
- 位于 `keep-alive` 中时，`activated` 后在下一帧 `resize`；`deactivated` 时断开 Observer，但不 `dispose`，以便恢复缓存状态。
- 组件卸载时解绑事件、断开 Observer 并 `dispose` 实例。

## 状态处理

- 容器尚未挂载或实例已销毁时，忽略 `setOption` / `resize`。
- `option` 就地修改嵌套字段不会触发更新；调用方需替换整个 `option` 对象（例如使用 `computed` 返回新对象）。合并结果是新对象，不改写模块级默认配置，也不向业务 option 回写坐标轴等默认字段。
- 柱状系列默认左右上角为 4px 圆角，两侧底角为直角。业务可通过 `itemStyle.borderRadius` 覆盖。
- 组件在 `showEmpty` 为 `true` 时展示空状态；默认仍渲染图表，空数据由业务 `option` 决定。

## 接口依赖

- 不请求业务接口，不依赖具体页面模块。
- 依赖 `echarts` 官方包的全量入口。

## 验收标准

- 不声明组件 `name`，避免被 `components` 目录的 eager 全局注册打进主包；业务页通过 `import DmCharts` 按需引用。
- 业务页只需传入 `option` / `events`，不必重复 `init`、监听 `resize` 或在卸载时 `dispose`。
- 同一容器多次进入初始化逻辑不会重复 `echarts.init`。
- `option` 引用变化后先按 series 类型与公共默认配置 merge，再按整份配置更新图表。
- 柱状系列默认左右上角为 4px 圆角，两侧底角为直角。业务可通过 `itemStyle.borderRadius` 覆盖。
- 容器尺寸变化、Tab 重新显示、`keep-alive` 激活后图表能铺满当前区域。
- 卸载后事件回调不再触发，实例已销毁。
- 格式检查、ESLint、类型检查和相关测试通过。
