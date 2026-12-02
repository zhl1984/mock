<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import { ThunderboltOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import {
  buildDatasetVectors,
  updateDataset,
  liveSearchEnabled,
} from "@/api/semantic-search";
import type { SearchDataset } from "@/api/semantic-search";
import { datasetSearchTransport } from "@/api/semantic-search/remote";
import { updateReferenceSettings } from "@/api/dataset-catalog";
import { useDatasetStore } from "@/stores/dataset";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "@/views/semantic-search/useText";
const props = defineProps<{
  datasetId: number;
  embedded?: boolean;
  snapshot?: SearchDataset;
  demoServer?: boolean;
  frameProgress?: {
    completed: number;
    total: number;
    running: boolean;
    disabled: boolean;
  };
}>();
const emit = defineEmits<{ generateFrames: [] }>();
const transportArgs = computed(() =>
  props.demoServer ? ([datasetSearchTransport] as const) : ([] as const),
);
const store = useSemanticSearchStore();
const datasets = useDatasetStore();
const { tr } = useSearchText();
const { t } = useI18n();
const busy = ref(false);
const errorPanels = ref<string[]>([]);
const item = computed(
  () => props.snapshot ?? store.datasets.find((d) => d.id === props.datasetId),
);
const job = computed(() =>
  [...(store.state?.jobs ?? [])]
    .reverse()
    .find((entry) => entry.datasetId === props.datasetId),
);
const jobProgress = computed(() =>
  job.value?.total
    ? Math.round((job.value.completed / job.value.total) * 100)
    : 0,
);
const buildDisabled = computed(() => {
  if (props.frameProgress) return props.frameProgress.disabled;
  // 引用副本复用已保存向量，不给服务端不存在的副本主键创建任务。
  if (props.snapshot) return true;
  const dataset = item.value;
  // 详情仅补齐缺失向量；数量全覆盖、空集、运行或保存中不再创建重复任务。
  if (props.embedded)
    return (
      busy.value ||
      !dataset ||
      dataset.imported <= 0 ||
      dataset.vectorState === "running" ||
      new Set(dataset.vectorIds).size >= dataset.imported
    );
  return (
    !dataset?.sampleIds.length ||
    (liveSearchEnabled && dataset.vectorState === "running")
  );
});
const buildLabel = computed(() =>
  tr(
    liveSearchEnabled
      ? "build"
      : item.value?.vectorState === "running"
        ? "finishJob"
        : "build",
  ),
);
const scenes = computed(() =>
  store.scenes.map((s) => ({ value: s.id, label: s.name })),
);
/** 修改统一等待文件保存，不以开关先变色冒充成功。 */
async function change(patch: { autoVector?: boolean; sceneIds?: number[] }) {
  busy.value = true;
  try {
    if (props.snapshot) {
      await updateReferenceSettings(props.datasetId, patch);
      await datasets.refreshCatalog();
    } else {
      await updateDataset(props.datasetId, patch, ...transportArgs.value);
      await store.refresh(...transportArgs.value);
    }
  } catch {
    message.error(tr("failed"));
  } finally {
    busy.value = false;
  }
}
/** 提交真实异步任务，任务进度由服务端回传，禁止人工标记完成。 */
async function build() {
  if (busy.value || buildDisabled.value) return;
  // 本地帧图使用详情页的模拟任务，不能向检索服务提交示例 ID。
  if (props.frameProgress) {
    emit("generateFrames");
    return;
  }
  busy.value = true;
  try {
    await buildDatasetVectors(
      props.datasetId,
      item.value?.vectorState === "running",
      ...transportArgs.value,
    );
    await store.refresh(...transportArgs.value);
    message.success(
      props.embedded
        ? t(
            item.value?.vectorState === "ready"
              ? "datasetImport.generationFinished"
              : "datasetImport.generationStarted",
          )
        : tr(
            item.value?.vectorState === "ready" ? "jobFinished" : "jobStarted",
          ),
    );
  } catch {
    message.error(tr("failed"));
  } finally {
    busy.value = false;
  }
}
/** Ant选择值转换在脚本处理，模板不依赖内部Select类型。 */
function handleScenes(value: unknown) {
  if (Array.isArray(value)) void change({ sceneIds: value.map(Number) });
}
onMounted(() => {
  if (props.frameProgress) return;
  void store
    .refresh(...transportArgs.value)
    .catch(() => message.error(tr("loadFailed")));
});
const completed = computed(
  () => props.frameProgress?.completed ?? item.value?.vectorIds.length ?? 0,
);
const total = computed(
  () => props.frameProgress?.total ?? item.value?.imported ?? 0,
);
</script>
<template>
  <section
    v-if="item || frameProgress"
    class="dataset-search-settings"
    :class="{ 'dss-embedded': embedded }"
  >
    <template v-if="embedded">
      <div class="dss-row items-center gap-16">
        <span class="dss-label font-base">{{
          t("datasetImport.generateRetrieval")
        }}</span>
        <div class="items-center gap-12 dss-actions">
          <a-tooltip
            :title="
              t(
                frameProgress
                  ? 'datasetImport.frameVectorCountTip'
                  : 'datasetImport.retrievalCountTip',
              )
            "
            ><span
              class="font-base dss-count"
              :aria-label="
                t('datasetImport.retrievalCount', {
                  ready: completed,
                  total,
                })
              "
              >{{ completed }} / {{ total }}</span
            ></a-tooltip
          >
          <a-tooltip :title="t('datasetImport.generateVectors')"
            ><a-button
              class="dd-vector-button flex-center"
              :aria-label="t('datasetImport.generateVectors')"
              :disabled="buildDisabled"
              :loading="busy"
              @click="build"
              ><template #icon><ThunderboltOutlined /></template></a-button
          ></a-tooltip>
        </div>
      </div>
      <a-progress
        v-if="
          frameProgress
            ? frameProgress.running
            : !snapshot && item?.vectorState === 'running'
        "
        :percent="
          frameProgress
            ? Math.round((completed * 100) / total)
            : liveSearchEnabled
              ? jobProgress
              : 45
        "
        status="active"
        class="m-t-16"
      />
      <a-alert
        v-if="job?.error"
        type="error"
        :message="job.error"
        class="m-t-16"
      />
      <a-collapse
        v-if="item?.errors?.length"
        v-model:active-key="errorPanels"
        ghost
        class="dss-errors m-t-12"
      >
        <a-collapse-panel
          key="errors"
          :header="t('datasetImport.errorCount', { count: item.errors.length })"
        >
          <div class="dss-error-list font-sm">
            <div
              v-for="(error, index) in item.errors"
              :key="index"
              class="m-b-8"
            >
              {{ error.name ?? error.sampleId }} · {{ error.reason }}
            </div>
          </div>
        </a-collapse-panel>
      </a-collapse>
    </template>
    <a-form v-else-if="item" layout="vertical"
      ><a-form-item :label="tr('scenes')"
        ><a-select
          :value="item.sceneIds"
          mode="multiple"
          :options="scenes"
          :disabled="busy"
          :placeholder="tr('selectScene')"
          @change="handleScenes"
      /></a-form-item>
      <div class="flex-between items-center gap-12 m-b-12">
        <strong>{{ tr("autoVector") }}</strong
        ><a-switch
          :checked="item.autoVector"
          :disabled="busy"
          @change="change({ autoVector: !item.autoVector })"
        />
      </div>
      <div class="items-center flex-wrap gap-12 m-t-16">
        <a-tag
          :color="
            item.vectorState === 'ready'
              ? 'success'
              : item.vectorState === 'running'
                ? 'processing'
                : 'default'
          "
          >{{ tr(item.vectorState) }}</a-tag
        ><span>{{
          tr("vectorCount", {
            ready: item.vectorIds.length,
            total: item.imported,
          })
        }}</span
        ><a-button :disabled="buildDisabled" :loading="busy" @click="build">{{
          buildLabel
        }}</a-button>
      </div>
      <a-progress
        v-if="!snapshot && item.vectorState === 'running'"
        :percent="liveSearchEnabled ? jobProgress : 45"
        status="active"
        class="m-t-16"
      />
      <a-alert
        v-if="job?.error"
        type="error"
        :message="job.error"
        class="m-t-16"
      />
      <div
        v-for="(error, index) in item.errors ?? []"
        :key="index"
        class="m-t-8"
      >
        {{ error.name ?? error.sampleId }} · {{ error.reason }}
      </div>
    </a-form>
  </section>
</template>
<style scoped>
.dataset-search-settings {
  max-width: 600px;
}
/* 内嵌信息组与基本字段采用相同的字号、字重和标签颜色。 */
.dss-embedded {
  max-width: none;
}
.dss-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 400px);
}
.dss-label {
  color: var(--dm-text-3);
  font-weight: 400;
}
.dss-actions {
  padding-left: 44px;
}
.dss-count {
  order: 1;
  white-space: nowrap;
}
.dss-errors {
  min-width: 0;
}
/* 真实错误按需展开并限高滚动，不能挤占下方图库。 */
.dss-error-list {
  max-height: 160px;
  overflow: auto;
  overflow-wrap: anywhere;
}
</style>
