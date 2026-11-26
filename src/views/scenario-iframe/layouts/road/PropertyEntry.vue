<template>
  <section class="road-property-entry" :class="entryClasses">
    <CommonPropertyPanel
      v-if="state"
      :key="propertyKey"
      :controlled-view="propertyView"
      @change="change"
    >
      <template v-if="state.propertyPanel" #layout="{ form }">
        <RoadPropertyPanel
          :panel="state.propertyPanel"
          :has-properties="state.schema.length > 0"
          :disabled="disabled"
          v-on="panelEvents"
        >
          <component :is="form" />
          <template v-if="state.qualitySession !== undefined" #quality>
            <RoadIssueForm
              v-if="objectSession"
              :key="objectSession.sessionId"
              :session="objectSession"
              :refresh-key="refreshKey"
              :validate="validateObject"
              inline
              @saved="issueSaved"
            />
          </template>
        </RoadPropertyPanel>
      </template>
    </CommonPropertyPanel>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useThemeStore } from "@/stores/theme";
import type { DynamicFormTheme } from "@/dynamic-form/types";
import type { ScenarioLayoutMessageProps } from "../../type";
import CommonPropertyPanel from "../common/PropertyPanel.vue";
import { getPanelPermissions } from "../common/permissions";
import RoadPropertyPanel from "./PropertyPanel.vue";
import RoadIssueForm from "./RoadIssueForm.vue";
import { parseQualitySession } from "./qualitySession";
import { createRoadQualityRequests } from "./qualityRequests";
import type { QualitySession } from "../common/qualitySession";
import type {
  RoadIntent,
  RoadPropertyPanel as RoadPropertyDetails,
} from "./types";
import {
  isControlledPropertySnapshot,
  useControlledPropertyPanel,
  type ControlledPropertyChange,
  type ControlledPropertySnapshot,
} from "../common/composables/useControlledPropertyPanel";

interface RoadPropertySnapshot extends ControlledPropertySnapshot {
  propertyPanel?: RoadPropertyDetails;
  qualitySession?: unknown;
}

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (event: "property-ready"): void;
  (event: "property-change", value: ControlledPropertyChange): void;
  (event: "road-intent", value: RoadIntent): void;
  (
    event: "quality-validate",
    value: { sessionId: string; requestId: string },
  ): void;
  (event: "quality-saved", value: { sessionId: string; issueId: number }): void;
}>();
const { t } = useI18n();
const route = useRoute();
const themeStore = useThemeStore();
const { state, disabled, change, acceptSnapshot, isCurrent } =
  useControlledPropertyPanel<RoadPropertySnapshot>({
    scope: () => ({
      taskId: String(route.params.taskId),
      itemId: String(route.params.itemId),
    }),
    readOnly: () => !getPanelPermissions(route).annotation,
    emitChange: (value) => emit("property-change", value),
  });
// 对象或帧改变时重建输入草稿，同一对象的字段回声不重新挂载表单。
const propertyKey = computed(() =>
  JSON.stringify([
    state.value?.context.taskId,
    state.value?.context.itemId,
    state.value?.context.frameId,
    state.value?.objectId,
  ]),
);
const theme = computed<DynamicFormTheme>(() =>
  themeStore.isDark ? "dark" : "light",
);
// 只向公共面板提供字段视图；道路元信息留在布局插槽中，不进入公共类型。
const propertyView = computed(() => ({
  schema: state.value?.schema ?? [],
  values: state.value?.values ?? null,
  disabled: disabled.value,
  theme: theme.value,
}));
const entryClasses = computed(() => ({ "rpe-dark": themeStore.isDark }));
const requests = createRoadQualityRequests();
const refreshKey = ref(0);
// 只对当前帧的单个真实对象显示审核输入；字段权限与审核权限分别计算。
const objectSession = computed(() => {
  const snapshot = state.value;
  const session = parseQualitySession(snapshot?.qualitySession);
  if (
    !snapshot?.propertyPanel?.canQualityComment ||
    !getPanelPermissions(route).review ||
    session?.dataSource !== "real" ||
    session.target?.scope !== "OBJECT" ||
    session.taskId !== snapshot.context.taskId ||
    session.itemId !== snapshot.context.itemId ||
    session.location?.frameId !== snapshot.context.frameId ||
    session.location.runtimeObjectId !== String(snapshot.objectId) ||
    String(session.target.objectId) !== String(snapshot.objectId)
  )
    return null;
  return session;
});
// 切换对象与撤权立即清理旧校验，字段同步回声沿用同一审核身份。
watch(
  () =>
    [objectSession.value?.sessionId, objectSession.value?.canCreate] as const,
  ([id, allowed], [previous]) => {
    if (previous !== id || !allowed) requests.cancel();
  },
);

/** 写入前重新向宿主校验帧、对象与锁，并核对响应到达时的身份。 */
async function validateObject(session: QualitySession) {
  const current = () =>
    objectSession.value?.sessionId === session.sessionId &&
    objectSession.value.canCreate;
  if (!current()) throw new Error(t("scenarioQuality.targetUnavailable"));
  const result = await requests.request(
    session.sessionId,
    "validate",
    (payload) => emit("quality-validate", payload),
  );
  if (result.status !== "success" || !current())
    throw new Error(t("scenarioQuality.targetUnavailable"));
}
/** 由宿主广播问题变化，属性窗口保留当前对象和滚动位置。 */
function issueSaved(issueId: number) {
  if (objectSession.value)
    emit("quality-saved", {
      sessionId: objectSession.value.sessionId,
      issueId,
    });
}

/** 校验道路元信息及可选显示开关，不给公共属性状态引入工作台依赖。 */
function isRoadSnapshot(value: unknown): value is RoadPropertySnapshot {
  if (!isControlledPropertySnapshot(value)) return false;
  const panel = (value as RoadPropertySnapshot).propertyPanel;
  if (panel === undefined) return true;
  return (
    !!panel &&
    (panel.showMetadata === undefined ||
      typeof panel.showMetadata === "boolean") &&
    [
      panel.title,
      panel.source,
      panel.annotator,
      panel.createdAt,
      panel.trackId,
    ].every((field) => typeof field === "string") &&
    [panel.showTrackId, panel.showClose, panel.canQualityComment].every(
      (field) => typeof field === "boolean",
    )
  );
}

// 注册器更换时先移除旧处理器；组件卸载时由 watch 清理，避免重复订阅。
watch(
  () => props.registerMessageHandler,
  (register, _previous, onCleanup) => {
    const unregister = register?.((message) => {
      if (message.source !== "scenario") return;
      if (message.type === "QUALITY_VALIDATE_RESULT") {
        requests.receive(
          "validate",
          message.payload,
          objectSession.value?.sessionId,
        );
        return;
      }
      if (message.type === "QUALITY_HISTORY_REFRESH") {
        const payload = message.payload as { sessionId?: string } | null;
        if (
          objectSession.value &&
          payload?.sessionId === objectSession.value.sessionId
        )
          refreshKey.value++;
        return;
      }
      if (
        message.type === "PROPERTY_OBJECT_SYNC" &&
        isRoadSnapshot(message.payload)
      )
        acceptSnapshot(message.payload);
    });
    onCleanup(() => {
      unregister?.();
      requests.cancel();
    });
  },
  { immediate: true },
);

// 同一组件跨任务复用时清空旧快照，通知宿主补发当前会话状态。
watch(
  () => [
    route.params.taskId,
    route.params.itemId,
    route.query.taskMode,
    route.query.itemMode,
  ],
  () => {
    state.value = null;
    emit("property-ready");
  },
);
onMounted(() => emit("property-ready"));

// 小尺寸属性 iframe 挂载期间解除页面最小宽度；卸载恢复，不影响其他布局。
onMounted(() => document.body.classList.add("road-pc-embedded"));
onBeforeUnmount(() => document.body.classList.remove("road-pc-embedded"));

// 专属操作捕获当前对象和版本，权限独立于通用属性编辑能力。
const panelEvents = computed(() => {
  const snapshot = state.value;
  /** 仅转发当前对象仍被授权的道路专属动作。 */
  function send(
    type:
      | "close-properties"
      | "copy-track-id"
      | "open-quality-comment"
      | "update-track-id",
    trackId = "",
  ) {
    if (!snapshot || snapshot.objectId === null || !isCurrent(snapshot)) return;
    const panel = snapshot.propertyPanel;
    if (type === "close-properties" && !panel?.showClose) return;
    if (type === "copy-track-id" && !panel?.showTrackId) return;
    if (type === "open-quality-comment" && !panel?.canQualityComment) return;
    if (type === "update-track-id" && (disabled.value || !panel?.showTrackId))
      return;
    const action =
      type === "update-track-id"
        ? { type, objectId: snapshot.objectId, trackId }
        : { type, objectId: snapshot.objectId };
    emit("road-intent", { context: { ...snapshot.context }, action });
  }
  return {
    close: () => send("close-properties"),
    "copy-track-id": () => send("copy-track-id"),
    "quality-comment": () => send("open-quality-comment"),
    "track-id-change": (trackId: string) => send("update-track-id", trackId),
  };
});
</script>

<style scoped>
:global(body.road-pc-embedded) {
  min-width: 0;
}
.road-property-entry {
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
.rpe-dark {
  --road-input-bg: #111c2d;
  --dm-bg-container: #111827;
  --dm-border: #26344b;
  --dm-text: #d7e0ee;
  --dm-text-2: #a6b3c7;
  --dm-text-3: #7f8ea6;
  --dm-primary-bg: #1c3456;
  --dm-primary: #5b9cf5;
}
</style>
