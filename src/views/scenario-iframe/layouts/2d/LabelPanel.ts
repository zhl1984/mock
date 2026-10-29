import { computed, defineComponent, h, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";

import type { DynamicFormField } from "@/dynamic-form/types";
import { scenarioIframeApi } from "@/views/scenario-iframe/api";

import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
} from "../../type";
import CommonLabelPanel from "../common/LabelPanel.vue";
import {
  toGlobalLabelPanelObjects,
  toLabelPanelLabels,
  toLabelSchemas,
} from "./data";

/** 从路由参数中提取单值 ID，数组参数只采用第一项。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 2D 标签面板适配组件：加载真实标签配置并消费宿主同步的标注对象。 */
export const TwoDLabelPanel = defineComponent({
  name: "TwoDLabelPanel",
  // 适配层自行透传 attrs，关闭自动继承避免事件监听被重复绑定。
  inheritAttrs: false,
  setup(_, { attrs }) {
    const route = useRoute();
    const { t } = useI18n();
    const labels = shallowRef<ScenarioLabelPanelLabel[]>([]);
    const globalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
    const schemasByLabel = shallowRef<Record<number, DynamicFormField[]>>({});
    const loaded = ref(false);
    /** 新宿主显式接管工具栏；未传参数时保留既有 iframe rail。 */
    const railEnabled = computed(() => route.query.panelRail !== "host");
    let loadSerial = 0;

    /** 读取标签配置和样本级全局属性；普通标注对象仍由宿主快照下发。 */
    async function loadData() {
      const taskId = getRouteId(route.params.taskId);
      const itemId = getRouteId(route.params.itemId);
      if (!taskId || !itemId) return;
      const serial = ++loadSerial;
      loaded.value = false;
      try {
        const [config, annotations] = await Promise.all([
          scenarioIframeApi.getLabelConfig(taskId),
          scenarioIframeApi.queryAnnotations(taskId, itemId),
        ]);
        if (serial !== loadSerial) return;
        labels.value = toLabelPanelLabels(
          config,
          t("scenarioIframeLayout.globalLabels"),
        );
        globalObjects.value = toGlobalLabelPanelObjects(
          config,
          annotations.globalLabelAttributes ?? [],
        );
        schemasByLabel.value = toLabelSchemas(config);
      } catch (error) {
        if (serial !== loadSerial) return;
        labels.value = [];
        globalObjects.value = [];
        schemasByLabel.value = {};
        message.error(
          error instanceof Error
            ? error.message
            : t("scenarioIframeLayout.loadFailed"),
        );
      } finally {
        // 子面板挂载后会发送 LABEL_PANEL_READY，此时标签配置已结束加载。
        if (serial === loadSerial) loaded.value = true;
      }
    }

    watch(
      () => [route.params.taskId, route.params.itemId],
      () => void loadData(),
      { immediate: true },
    );
    return () =>
      h(CommonLabelPanel, {
        ...attrs,
        loading: !loaded.value,
        railEnabled: railEnabled.value,
        labels: labels.value,
        objects: globalObjects.value,
        schemasByLabel: schemasByLabel.value,
        collectGlobalLabelAttributes: true,
      });
  },
});
