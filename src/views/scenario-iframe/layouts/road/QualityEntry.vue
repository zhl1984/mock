<template>
  <section
    class="road-quality-entry"
    :class="{ 'rqe-history': history }"
    @click.capture="handleHistoryClick"
  >
    <a-empty
      v-if="!session"
      :description="t('scenarioQuality.targetUnavailable')"
    />
    <CommonQcHistory
      v-else-if="history"
      :session="session"
      :data-source="dataSource"
      :locate="locate"
      compact
      @close="close"
    />
    <CommonQualityPanel
      v-else
      :session="session"
      :data-source="dataSource"
      compact
      @saved="saved"
      @close="close"
    >
      <template #actions="{ save, saving, canSave }">
        <footer class="rqe-actions">
          <a-button
            type="primary"
            :loading="saving"
            :disabled="!canSave"
            @click="save"
            >{{ t("scenarioIframeLayout.saveQualityComment") }}</a-button
          >
        </footer>
      </template>
    </CommonQualityPanel>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { generateId } from "@/utils/id";
import { createQualityMockDataSource } from "@/api/scenario-iframe/qualityMock";
import { createQualityRealDataSource } from "@/api/scenario-iframe/qualityReal";
import CommonQualityPanel from "../common/QualityPanel.vue";
import CommonQcHistory from "../common/QcHistory.vue";
import type {
  QualityActionResult,
  QualitySession,
  QualitySessionRecord,
} from "../common/qualitySession";
import type { ScenarioLayoutMessageProps } from "../../type";
import { parseQualitySession } from "./qualitySession";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (event: "quality-ready"): void;
  (event: "quality-close", payload: { sessionId: string }): void;
  (
    event: "quality-saved",
    payload: { sessionId: string; record: QualitySessionRecord },
  ): void;
  (
    event: "quality-validate",
    payload: { sessionId: string; requestId: string },
  ): void;
  (
    event: "quality-locate",
    payload: {
      sessionId: string;
      requestId: string;
      record: QualitySessionRecord;
    },
  ): void;
}>();
const route = useRoute();
const { t } = useI18n();
const session = shallowRef<QualitySession>();
// 只有新增专属布局启用 Mock，既有 qc/2D 不读取此开关。
const mockEnabled = import.meta.env.DEV && route.query.qualityMock === "1";
const history = computed(() => route.query.layoutId === "pc-qc-history");

/** PC 暂停详情入口；捕获卡片鼠标及键盘合成点击，保留搜索、刷新和分页操作。 */
function handleHistoryClick(event: MouseEvent) {
  if (
    history.value &&
    event.target instanceof Element &&
    event.target.closest(".sqh-record")
  ) {
    event.preventDefault();
    event.stopPropagation();
  }
}

const REQUEST_TIMEOUT_MS = 10000;
const pending = new Map<
  string,
  {
    sessionId: string;
    kind: "validate" | "locate";
    resolve: (value: QualityActionResult) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();
/** 写入前向宿主重新检查冻结目标和权限，不能只信任打开时的会话。 */
async function beforeSave(snapshot: QualitySession) {
  if (
    !session.value?.canCreate ||
    snapshot.sessionId !== session.value.sessionId
  )
    throw new Error(t("scenarioQuality.targetUnavailable"));
  const result = await requestHost("validate");
  if (
    result.status !== "success" ||
    !session.value?.canCreate ||
    snapshot.sessionId !== session.value.sessionId
  )
    throw new Error(t("scenarioQuality.targetUnavailable"));
}
const dataSource = mockEnabled
  ? createQualityMockDataSource({
      failure:
        route.query.qualityMockFailure === "save" ||
        route.query.qualityMockFailure === "list"
          ? route.query.qualityMockFailure
          : undefined,
      delayMs: Number(route.query.qualityMockDelay) || 0,
      beforeSave,
    })
  : createQualityRealDataSource({ beforeSave });

/** 布局只做道路通信适配，公共 Panel 管理请求期间的展示状态。 */
function requestHost(
  kind: "validate" | "locate",
  record?: QualitySessionRecord,
): Promise<QualityActionResult> {
  const sessionId = session.value?.sessionId ?? "";
  const requestId = generateId();
  if (!sessionId)
    return Promise.resolve({ sessionId, requestId, status: "unavailable" });
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      resolve({ sessionId, requestId, status: "failed" });
    }, REQUEST_TIMEOUT_MS);
    pending.set(requestId, { sessionId, kind, resolve, timer });
    if (kind === "locate" && record)
      emit("quality-locate", { sessionId, requestId, record });
    else emit("quality-validate", { sessionId, requestId });
  });
}

/** 用历史自身的样本/帧提示请求定位，不替换为当前选择。 */
function locate(record: QualitySessionRecord) {
  return requestHost("locate", record);
}

/** 新旧会话互斥；销毁、撤权时释放计时器并结束待决操作。 */
function cancelPending(kind?: "validate") {
  pending.forEach(
    ({ sessionId, kind: pendingKind, resolve, timer }, requestId) => {
      // 新增权限撤销不影响只读历史定位，只有会话销毁才取消全部请求。
      if (kind && pendingKind !== kind) return;
      clearTimeout(timer);
      resolve({ sessionId, requestId, status: "unavailable" });
      pending.delete(requestId);
    },
  );
}

// 管理器已校验窗口及 origin；这里再校验任务、样本、会话与消息用途，卸载时注销。
const unregister = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario") return;
  if (message.type === "QUALITY_SESSION_SYNC") {
    const incoming = parseQualitySession(message.payload);
    if (
      !incoming ||
      incoming.dataSource !== (mockEnabled ? "mock" : "real") ||
      incoming.taskId !== String(route.params.taskId) ||
      incoming.itemId !== String(route.params.itemId)
    )
      return;
    if (session.value && incoming.sessionId !== session.value.sessionId)
      cancelPending();
    // 同一会话只更新能力，不能让选择回声悄悄迁移已冻结的目标。
    session.value =
      session.value?.sessionId === incoming.sessionId
        ? { ...session.value, canCreate: incoming.canCreate }
        : incoming;
    if (!incoming.canCreate) cancelPending("validate");
    return;
  }
  if (
    message.type !== "QUALITY_VALIDATE_RESULT" &&
    message.type !== "QUALITY_LOCATE_RESULT"
  )
    return;
  if (!message.payload || typeof message.payload !== "object") return;
  const result = message.payload as QualityActionResult;
  const waiter = pending.get(result.requestId);
  const kind =
    message.type === "QUALITY_VALIDATE_RESULT" ? "validate" : "locate";
  if (
    !waiter ||
    waiter.kind !== kind ||
    result.sessionId !== session.value?.sessionId ||
    waiter.sessionId !== result.sessionId ||
    !["success", "unavailable", "failed"].includes(result.status)
  )
    return;
  clearTimeout(waiter.timer);
  pending.delete(result.requestId);
  waiter.resolve(result);
});
onMounted(() => {
  emit("quality-ready");
});
onBeforeUnmount(() => {
  unregister?.();
  cancelPending();
  session.value = undefined;
});

/** 保存只由公共 Panel 执行；宿主收到消息关闭窗口，不重复保存。 */
function saved(record: QualitySessionRecord) {
  if (session.value)
    emit("quality-saved", { sessionId: session.value.sessionId, record });
}

/** 关闭沿用当前会话标识，旧窗口响应不能关闭新窗口。 */
function close() {
  if (session.value)
    emit("quality-close", { sessionId: session.value.sessionId });
}
</script>

<style scoped>
.road-quality-entry {
  width: 100%;
  height: 100%;
  min-height: 0;
}

/* 临时限制只作用于 PC 历史外壳，公共历史组件及其他工作台保持原行为。 */
.rqe-history :deep(.qch-filter-button) {
  display: none;
}

/* 搜索框使用 36px；刷新按钮同步高度，避免沿用 Ant 按钮默认的 32px。 */
.rqe-history :deep(.qch-toolbar > .ant-btn) {
  height: 36px;
}

.rqe-history :deep(.sqh-record) {
  cursor: default;
}

.rqe-history :deep(.sqh-record:hover),
.rqe-history :deep(.sqh-record:focus-visible) {
  background: var(--dm-bg-container);
}

/* PC 意见弹窗独立决定按钮排列，公共 Panel 不提供 footer 样式。 */
.rqe-actions {
  display: flex;
  justify-content: flex-end;
  padding: 12px 16px;
  border-top: 1px solid var(--dm-border-2);
}
</style>
