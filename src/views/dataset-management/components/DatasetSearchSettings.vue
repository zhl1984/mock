<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import {
  buildDatasetVectors,
  updateDataset,
  liveSearchEnabled,
} from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "@/views/semantic-search/useText";
const props = defineProps<{ datasetId: number }>();
const store = useSemanticSearchStore();
const { tr } = useSearchText();
const busy = ref(false);
const item = computed(() =>
  store.datasets.find((d) => d.id === props.datasetId),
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
const buildDisabled = computed(
  () =>
    !item.value?.sampleIds.length ||
    (liveSearchEnabled && item.value?.vectorState === "running"),
);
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
    await updateDataset(props.datasetId, patch);
    await store.refresh();
  } catch {
    message.error(tr("failed"));
  } finally {
    busy.value = false;
  }
}
/** 提交真实异步任务，任务进度由服务端回传，禁止人工标记完成。 */
async function build() {
  busy.value = true;
  try {
    await buildDatasetVectors(
      props.datasetId,
      item.value?.vectorState === "running",
    );
    await store.refresh();
    message.success(
      tr(item.value?.vectorState === "ready" ? "jobFinished" : "jobStarted"),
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
onMounted(() => store.refresh().catch(() => message.error(tr("loadFailed"))));
</script>
<template>
  <section v-if="item" class="dataset-search-settings">
    <a-form layout="vertical"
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
        v-if="item.vectorState === 'running'"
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
.dss-muted {
  color: var(--dm-text-3);
}
</style>
