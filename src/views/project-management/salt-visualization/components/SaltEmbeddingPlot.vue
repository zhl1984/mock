<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import type { CustomSeriesOption, EChartsOption } from "echarts";
import type { SaltRound, SaltVisualization } from "@/api/salt-visualization";
import { useEcharts } from "@/components/Charts/useEcharts";

/**
 * points 是固定投影，round 仅决定新增标注和覆盖半径。
 * 本组件不生成数据，不改变业务快照，也不将投影距离解释为模型准确率。
 * compact 用于详情预览，禁用滚轮缩放以免截获详情页滚动。
 */
const props = defineProps<{
  data: SaltVisualization;
  round: SaltRound;
  compact?: boolean;
}>();
const { t } = useI18n();
const { token } = theme.useToken();
const categoryKeys = ["A", "B", "C"];
/**
 * 采用已有主题令牌，图表与旁边 DOM 图例在深浅色下保持同一语义。
 * 不通过 CSS 变量字符串设置 canvas 颜色，ECharts 需要解析后的颜色值。
 */
const option = computed<EChartsOption>(() => {
  const colors = [
    token.value.colorSuccess,
    token.value.colorPrimary,
    token.value.colorWarning,
  ];
  const textColor = token.value.colorTextSecondary;
  const annotationById = new Map(
    props.round.annotations.map((item) => [item.pointId, item]),
  );
  const annotations: CustomSeriesOption = {
    // 系列 ID 稳定，更新时让 ECharts 识别历史标注并插值半径。
    id: "annotations",
    type: "custom",
    clip: true,
    z: 3,
    // 标注圆域不截获鼠标，让下方样本点提供统一的悬停说明。
    silent: true,
    // 圆域按坐标换算为椭圆，x/y 像素比例不同也与覆盖计算保持一致。
    renderItem: (_params, api) => {
      const [x, y] = api.coord([api.value(0), api.value(1)]);
      const radius = Number(api.value(2));
      const edgeX = api.coord([Number(api.value(0)) + radius, api.value(1)]);
      const edgeY = api.coord([api.value(0), Number(api.value(1)) + radius]);
      const isNew = Number(api.value(3)) === 1;
      // 新增点除红色外还与普通样本使用不同形状，降低仅靠颜色识别的负担。
      const stroke = isNew
        ? token.value.colorError
        : token.value.colorTextSecondary;
      const markSize = props.compact ? 2.5 : 4;
      return {
        type: "group",
        children: [
          {
            type: "ellipse",
            shape: {
              cx: x,
              cy: y,
              rx: Math.abs(edgeX[0]! - x!),
              ry: Math.abs(edgeY[1]! - y!),
            },
            style: {
              fill: isNew
                ? token.value.colorErrorBg
                : token.value.colorPrimaryBg,
              stroke,
              lineWidth: 0.6,
              opacity: 0.38,
            },
            // 动画改变覆盖边界，不移动中心，保持跨轮次的空间可比性。
            transition: ["shape"],
            ...(props.compact
              ? { enterFrom: { shape: { rx: 0, ry: 0 } } }
              : {}),
          },
          {
            type: "line",
            shape: {
              x1: x! - markSize,
              y1: y! - markSize,
              x2: x! + markSize,
              y2: y! + markSize,
            },
            style: { stroke, lineWidth: 1.4 },
          },
          {
            type: "line",
            shape: {
              x1: x! - markSize,
              y1: y! + markSize,
              x2: x! + markSize,
              y2: y! - markSize,
            },
            style: { stroke, lineWidth: 1.4 },
          },
        ],
      };
    },
    data: props.round.annotations.map((item) => {
      // API 模型保证标注 ID 必须存在于同一快照的点集合。
      const point = props.data.points.find(
        (candidate) => candidate.id === item.pointId,
      )!;
      return {
        id: String(item.pointId),
        value: [
          point.x,
          point.y,
          item.radius,
          Number(
            // R0 为已有初始标注；后续轮次才区分本轮新增点。
            item.addedRound === props.round.roundNo && props.round.roundNo > 0,
          ),
        ],
      };
    }),
  };
  return {
    animation: !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
      .matches,
    ...(props.compact ? { animationDuration: 600 } : {}),
    animationDurationUpdate: 750,
    grid: { left: 28, right: 28, top: 24, bottom: props.compact ? 14 : 38 },
    // 投影固定在 0–100；坐标轴不暗示原始特征的物理单位。
    xAxis: { type: "value", min: 0, max: 100, show: false },
    yAxis: { type: "value", min: 0, max: 100, show: false },
    dataZoom: [
      // 不过滤窗口外的数据，避免缩放改变数据总数与覆盖率口径。
      {
        id: "x",
        type: "inside",
        xAxisIndex: 0,
        filterMode: "none",
        disabled: props.compact,
        zoomOnMouseWheel: true,
      },
      {
        id: "y",
        type: "inside",
        yAxisIndex: 0,
        filterMode: "none",
        disabled: props.compact,
        zoomOnMouseWheel: true,
      },
    ],
    tooltip: {
      trigger: "item",
      // 文本由画布渲染，未来样本元数据不经过 HTML 字符串注入。
      renderMode: "richText",
      backgroundColor: token.value.colorBgElevated,
      borderColor: token.value.colorBorderSecondary,
      textStyle: { color: token.value.colorText },
      formatter: (params) => {
        // 自定义圆域系列是 silent，只有合法散点才展示样本信息。
        const item = Array.isArray(params) ? params[0] : params;
        if (!item || !Array.isArray(item.value)) return "";
        const id = Number(item.value[2]);
        const annotation = annotationById.get(id);
        return `${t("projectManagement.saltVisualization.sample", { id: id + 1 })}\n${item.seriesName}\n${annotation ? t("projectManagement.saltVisualization.addedAt", { round: annotation.addedRound }) : t("projectManagement.saltVisualization.unlabeled")}`;
      },
    },
    // 预览节省坐标注释空间，工作台明确注明投影只作示意。
    graphic: props.compact
      ? []
      : [
          {
            type: "text",
            left: 20,
            top: 18,
            style: {
              text: t("projectManagement.saltVisualization.axisY"),
              fill: textColor,
              fontSize: 12,
            },
          },
          {
            type: "text",
            left: "center",
            bottom: 12,
            style: {
              text: t("projectManagement.saltVisualization.axisX"),
              fill: textColor,
              fontSize: 12,
            },
          },
        ],
    series: [
      ...categoryKeys.map((category, index) => ({
        // 三类点分别成系列，主题变化不会改变类别与坐标的归属。
        id: category,
        name: t("projectManagement.saltVisualization.category", { category }),
        type: "scatter" as const,
        symbolSize: props.compact ? 2.2 : 3,
        itemStyle: { color: colors[index], opacity: 0.82 },
        emphasis: { scale: 2.5 },
        data: props.data.points
          .filter((point) => point.category === index)
          .map((point) => [point.x, point.y, point.id]),
      })),
      annotations,
    ],
  };
});

// 详情预览首次可见时绘制；轮次更新保留缩放窗口和系列身份。
const { containerRef, getInstance } = useEcharts(option, undefined, {
  deferUntilVisible: () => Boolean(props.compact),
  updateOptions: { replaceMerge: ["series"] },
});

/** 同时重置两个投影维度的缩放，保留当前轮次。 */
function resetView() {
  getInstance()?.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
}
defineExpose({ resetView });
</script>

<template>
  <div
    ref="containerRef"
    class="salt-embedding-plot"
    role="img"
    :aria-label="
      t('projectManagement.saltVisualization.plotDescription', {
        round: round.roundNo,
        selected: round.annotations.length,
        total: data.points.length,
      })
    "
  />
</template>

<style scoped>
.salt-embedding-plot {
  width: 100%;
  height: 100%;
  min-height: 0;
}
</style>
