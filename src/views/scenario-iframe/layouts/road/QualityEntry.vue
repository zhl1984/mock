<template>
  <section
    class="road-quality-entry"
    :class="{ 'rqe-history': history && mockEnabled }"
    @click.capture="handleHistoryClick"
  >
    <a-empty
      v-if="!session"
      :description="t('scenarioQuality.targetUnavailable')"
    />
    <RoadReviewList
      v-else-if="!mockEnabled && history"
      :key="session.sessionId"
      :session="session"
      :targets="targets"
      :refresh-key="refreshKey"
      :validate="beforeSave"
      :locate="locate"
      @open-sample="
        emit('quality-open-sample', { sessionId: session.sessionId })
      "
      @saved="issueSaved"
      @close="close"
    />
    <RoadIssueForm
      v-else-if="!mockEnabled"
      :session="session"
      :refresh-key="refreshKey"
      :validate="beforeSave"
      @saved="issueSaved"
      @close="close"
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
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { createRoadQualityRequests } from "./qualityRequests";
import { createQualityMockDataSource } from "@/api/scenario-iframe/qualityMock";
import RoadReviewList from "./RoadReviewList.vue";
import RoadIssueForm from "./RoadIssueForm.vue";
import { readRoadTargetIndex } from "./roadReview";
import type { QualityAnnotationTarget } from "../../templates/qualityReview";
import CommonQualityPanel from "../common/QualityPanel.vue";
import { getPanelPermissions } from "../common/permissions";
import CommonQcHistory from "../common/QcHistory.vue";
import type {
  QualitySession,
  QualitySessionRecord,
} from "../common/qualitySession";
import type { ScenarioLayoutMessageProps } from "../../type";
import { parseQualitySession } from "./qualitySession";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (event: "quality-ready"): void;
  (event: "quality-close", payload: { sessionId: string }): void;
  (event: "quality-open-sample", payload: { sessionId: string }): void;
  (
    event: "quality-saved",
    payload:
      | { sessionId: string; record: QualitySessionRecord }
      | { sessionId: string; issueId: number },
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
      openProperty?: boolean;
    },
  ): void;
}>();
const route = useRoute();
const { t } = useI18n();
const session = shallowRef<QualitySession>();
const targets = shallowRef<QualityAnnotationTarget[] | null>(null);
const refreshKey = ref(0);
// 只有新增专属布局启用 Mock，既有 qc/2D 不读取此开关。
const mockEnabled = import.meta.env.DEV && route.query.qualityMock === "1";
const history = computed(() => route.query.layoutId === "pc-qc-history");

/** PC 暂停详情入口；捕获卡片鼠标及键盘合成点击，保留搜索、刷新和分页操作。 */
function handleHistoryClick(event: MouseEvent) {
  if (
    mockEnabled &&
    history.value &&
    event.target instanceof Element &&
    event.target.closest(".sqh-record")
  ) {
    event.preventDefault();
    event.stopPropagation();
  }
}

const requests = createRoadQualityRequests();
/** 写入前向宿主重新检查冻结目标和权限，不能只信任打开时的会话。 */
async function beforeSave(snapshot: QualitySession) {
  if (
    !session.value?.canCreate ||
    snapshot.sessionId !== session.value.sessionId
  )
    throw new Error(t("scenarioQuality.targetUnavailable"));
  const result = await requests.request(
    snapshot.sessionId,
    "validate",
    (payload) => emit("quality-validate", payload),
  );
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
  : undefined;

/** 用历史自身的样本/帧提示请求定位，不替换为当前选择。 */
function locate(record: QualitySessionRecord, openProperty = false) {
  return requests.request(session.value?.sessionId ?? "", "locate", (payload) =>
    emit("quality-locate", { ...payload, record, openProperty }),
  );
}

// 管理器已校验窗口及 origin；这里再校验任务、样本、会话与消息用途，卸载时注销。
const unregister = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario") return;
  if (message.type === "QUALITY_SESSION_SYNC") {
    const incoming = parseQualitySession(
      message.payload,
      history.value && !getPanelPermissions(route).review,
    );
    if (
      !incoming ||
      incoming.dataSource !== (mockEnabled ? "mock" : "real") ||
      incoming.taskId !== String(route.params.taskId) ||
      incoming.itemId !== String(route.params.itemId)
    )
      return;
    if (session.value && incoming.sessionId !== session.value.sessionId) {
      requests.cancel();
      targets.value = null;
    }
    // 正式只读入口不能被旧窗口的能力回声提升为可写。
    const canCreate = incoming.canCreate && getPanelPermissions(route).review;
    // 同一会话只更新能力，不能让选择回声悄悄迁移已冻结的目标。
    session.value =
      session.value?.sessionId === incoming.sessionId
        ? { ...session.value, canCreate }
        : { ...incoming, canCreate };
    if (!canCreate) requests.cancel("validate");
    return;
  }
  if (
    message.type === "QUALITY_TARGET_INDEX" ||
    message.type === "QUALITY_HISTORY_REFRESH"
  ) {
    const payload = message.payload as {
      sessionId?: string;
      targets?: unknown;
    } | null;
    if (!session.value || payload?.sessionId !== session.value.sessionId)
      return;
    if (message.type === "QUALITY_TARGET_INDEX")
      targets.value = readRoadTargetIndex(payload.targets);
    else refreshKey.value++;
    return;
  }
  if (
    message.type !== "QUALITY_VALIDATE_RESULT" &&
    message.type !== "QUALITY_LOCATE_RESULT"
  )
    return;
  requests.receive(
    message.type === "QUALITY_VALIDATE_RESULT" ? "validate" : "locate",
    message.payload,
    session.value?.sessionId,
  );
});
onMounted(() => {
  document.body.classList.add("road-quality-embedded");
  emit("quality-ready");
});
onBeforeUnmount(() => {
  document.body.classList.remove("road-quality-embedded");
  unregister?.();
  requests.cancel();
  session.value = undefined;
});

/** 保存只由公共 Panel 执行；宿主收到消息关闭窗口，不重复保存。 */
function saved(record: QualitySessionRecord) {
  if (session.value)
    emit("quality-saved", { sessionId: session.value.sessionId, record });
}

/** 通知宿主刷新同一样本内的其他审核面板。 */
function issueSaved(issueId: number, savedSessionId?: string) {
  const sessionId = savedSessionId ?? session.value?.sessionId;
  if (sessionId) emit("quality-saved", { sessionId, issueId });
}

/** 关闭沿用当前会话标识，旧窗口响应不能关闭新窗口。 */
function close() {
  if (session.value)
    emit("quality-close", { sessionId: session.value.sessionId });
}
</script>

<style scoped>
:global(body.road-quality-embedded) {
  min-width: 0;
}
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
