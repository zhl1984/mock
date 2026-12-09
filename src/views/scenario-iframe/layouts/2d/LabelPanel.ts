import {
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import type { PropType } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { Empty, message } from "ant-design-vue";

import { useUserStore } from "@/stores/user";
import type { DynamicFormField } from "@/dynamic-form/types";
import type {
  ScenarioIframeGlobalLabelAttribute,
  ScenarioIframeLabelConfig,
} from "@/views/scenario-iframe/api";

import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioRegisterMessageHandler,
} from "../../type";
import CommonLabelPanel from "../common/LabelPanel.vue";
import {
  toGlobalLabelPanelObjects,
  toLabelPanelLabels,
  toLabelSchemas,
} from "./data";
import {
  getTwoDLabelPanelDataError,
  isTwoDLabelPanelData,
  TWO_D_PANEL_DATA,
  TWO_D_PANEL_LOAD_TIMEOUT,
} from "./initialization";

/** 从路由参数中提取单值 ID，数组参数只采用第一项。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 2D 标签面板仅消费宿主已加载的初始化数据和画布标注快照。 */
export const TwoDLabelPanel = defineComponent({
  name: "TwoDLabelPanel",
  // 适配层自行透传 attrs，关闭自动继承避免事件监听被重复绑定。
  inheritAttrs: false,
  props: {
    registerMessageHandler: {
      type: Function as PropType<ScenarioRegisterMessageHandler>,
      default: undefined,
    },
  },
  emits: ["label-initialize"],
  setup(props, { attrs, emit }) {
    const route = useRoute();
    const userStore = useUserStore();
    const { t } = useI18n();
    const labels = shallowRef<ScenarioLabelPanelLabel[]>([]);
    const globalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
    const schemasByLabel = shallowRef<Record<number, DynamicFormField[]>>({});
    const loaded = ref(false);
    const initializationError = ref("");
    let loadSerial = 0;
    let mounted = false;
    let acceptedContext = "";
    let loadTimeout: ReturnType<typeof setTimeout> | undefined;

    /** 结束当前初始化等待，切换样本和卸载时不能残留超时提示。 */
    function clearLoadTimeout() {
      clearTimeout(loadTimeout);
      loadTimeout = undefined;
    }

    /** 通过原有适配函数构建独立快照，不让面板修改宿主数据。 */
    function applyData(
      config: ScenarioIframeLabelConfig,
      attributes: ScenarioIframeGlobalLabelAttribute[],
    ) {
      labels.value = toLabelPanelLabels(
        config,
        t("scenarioIframeLayout.globalLabels"),
      );
      globalObjects.value = toGlobalLabelPanelObjects(config, attributes);
      schemasByLabel.value = toLabelSchemas(config);
    }

    /** 缺失或非法快照明确报错，禁止悄悄回退请求造成重复查询。 */
    function handleInitializationFailure(reason: "timeout" | "invalid") {
      clearLoadTimeout();
      initializationError.value = t(
        reason === "timeout"
          ? "scenarioIframeLayout.panelDataTimeout"
          : "scenarioIframeLayout.panelDataInvalid",
      );
      message.error(initializationError.value);
    }

    /** 先注册监听再请求宿主数据，并复用路由守卫已加载的账号 ID。 */
    function requestHostData() {
      clearLoadTimeout();
      loadTimeout = setTimeout(
        () => handleInitializationFailure("timeout"),
        TWO_D_PANEL_LOAD_TIMEOUT,
      );
      emit("label-initialize", {
        taskId: getRouteId(route.params.taskId),
        itemId: getRouteId(route.params.itemId),
        userId: userStore.user?.id ?? null,
      });
    }

    const unregister = props.registerMessageHandler?.((incoming) => {
      if (incoming.source !== "scenario" || incoming.type !== TWO_D_PANEL_DATA)
        return;
      const payload = incoming.payload;
      const taskId = getRouteId(route.params.taskId);
      const itemId = getRouteId(route.params.itemId);
      // 路由切换中的旧样本消息直接丢弃，不能清空新样本或覆盖编辑。
      if (
        payload &&
        typeof payload === "object" &&
        "taskId" in payload &&
        "itemId" in payload &&
        (String(payload.taskId) !== taskId || String(payload.itemId) !== itemId)
      )
        return;
      // 当前上下文已初始化时不再消费快照，保留用户尚未保存的属性草稿。
      const context = JSON.stringify([taskId, itemId]);
      if (acceptedContext === context) return;
      if (!isTwoDLabelPanelData(payload)) {
        if (import.meta.env.DEV)
          console.error(
            "[2D label panel] Invalid initialization field:",
            getTwoDLabelPanelDataError(payload),
          );
        handleInitializationFailure("invalid");
        return;
      }
      acceptedContext = context;
      clearLoadTimeout();
      initializationError.value = "";
      applyData(payload.labelConfig, payload.GLOBAL);
      const serial = loadSerial;
      // 等公共面板收到新配置后才触发原 LABEL_PANEL_READY 补发画布快照。
      void nextTick(() => {
        if (serial === loadSerial) loaded.value = true;
      });
    });

    /** 初始化前忽略画布快照；成功后宿主会按原就绪通知重新发送。 */
    const registerPanelMessageHandler: ScenarioRegisterMessageHandler = (
      handler,
    ) =>
      props.registerMessageHandler?.((incoming) => {
        if (!loaded.value && incoming.type === "ANNOTATIONS_SYNC") return;
        handler(incoming);
      }) ?? (() => undefined);

    /** 切换上下文后清空旧数据并重新握手，初始化由宿主统一提供。 */
    function initializeData() {
      const taskId = getRouteId(route.params.taskId);
      const itemId = getRouteId(route.params.itemId);
      if (!taskId || !itemId) return;
      loadSerial += 1;
      loaded.value = false;
      initializationError.value = "";
      clearLoadTimeout();
      acceptedContext = "";
      labels.value = [];
      globalObjects.value = [];
      schemasByLabel.value = {};
      if (mounted) requestHostData();
    }

    watch(() => [route.params.taskId, route.params.itemId], initializeData, {
      immediate: true,
    });
    onMounted(() => {
      mounted = true;
      requestHostData();
    });
    onBeforeUnmount(() => {
      loadSerial += 1;
      clearLoadTimeout();
      unregister?.();
    });
    return () => {
      // 初始化失败时明确展示错误；保留适配层监听以接受宿主迟到的有效快照。
      if (initializationError.value)
        return h(Empty, { description: initializationError.value });
      return h(CommonLabelPanel, {
        ...attrs,
        registerMessageHandler: registerPanelMessageHandler,
        loading: !loaded.value,
        labels: labels.value,
        objects: globalObjects.value,
        schemasByLabel: schemasByLabel.value,
        collectGlobalLabelAttributes: true,
        hideEmptyGroups: true,
      });
    };
  },
});
