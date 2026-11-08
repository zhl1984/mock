<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { ThunderboltOutlined } from "@ant-design/icons-vue";
import { updateReferenceSettings } from "@/api/dataset-catalog";
import { getSearchScenes } from "@/api/semantic-search";
import {
  updateUnifiedImportSettings,
  type ImportDesignRecord,
} from "@/api/dataset-import-design";
import { useDatasetStore } from "@/stores/dataset";
const props = defineProps<{
  record: ImportDesignRecord;
  embedded?: boolean;
  reference?: boolean;
}>();
const { t } = useI18n();
const datasets = useDatasetStore();
const busy = ref(false);
const scenes = shallowRef<{ value: number; label: string }[]>([]);
const vectorAvailable = computed(
  () => props.record.type === "image" || props.record.type === "video",
);
/** 场景与其他页面同源加载，不以新静态列表替代既有配置。 */
onMounted(async () => {
  try {
    scenes.value = (await getSearchScenes()).map((scene) => ({
      value: scene.id,
      label: scene.name,
    }));
  } catch {
    message.error(t("semanticSearch.loadFailed"));
  }
});
/** 设置保存完成后整体刷新；错误保留上次成功的状态。 */
async function handleChange(patch: {
  sceneIds?: number[];
  autoVector?: boolean;
}): Promise<void> {
  busy.value = true;
  try {
    if (props.reference) {
      await updateReferenceSettings(props.record.dataset.id, patch);
      await datasets.refreshCatalog();
    } else {
      await updateUnifiedImportSettings(props.record.dataset.id, patch);
      await datasets.refreshImportDesignRecords();
    }
  } catch {
    message.error(t("semanticSearch.failed"));
  } finally {
    busy.value = false;
  }
}
/** Select值统一在脚本收窄，不在模板转换类型。 */
function handleScenes(value: unknown): void {
  if (Array.isArray(value) && value.every((id) => typeof id === "number"))
    void handleChange({ sceneIds: value });
}
/** 正式向量任务尚未提供，保留真实失败反馈，不模拟任务已经完成。 */
function handleBuild(): void {
  message.info(t("datasetImport.previewBuild"));
}
</script>
<template>
  <section
    class="unified-dataset-settings"
    :class="{ 'uds-embedded': embedded }"
  >
    <template v-if="embedded">
      <div class="uds-row items-center gap-16 m-b-12">
        <label
          class="uds-label font-base"
          :for="`design-dataset-scenes-${record.dataset.id}`"
          >{{ t("semanticSearch.scenes") }}</label
        >
        <a-select
          :id="`design-dataset-scenes-${record.dataset.id}`"
          class="uds-scene-select"
          :value="record.sceneIds"
          mode="multiple"
          max-tag-count="responsive"
          :options="scenes"
          :disabled="busy"
          :placeholder="t('semanticSearch.selectScene')"
          @change="handleScenes"
        />
      </div>
      <div v-if="vectorAvailable" class="uds-row items-center gap-16">
        <span class="uds-label font-base">{{
          t("datasetImport.generateRetrieval")
        }}</span>
        <div class="items-center gap-12">
          <a-tooltip :title="t('datasetImport.retrievalUnknown')"
            ><span class="font-base">-- / --</span></a-tooltip
          >
          <a-tooltip :title="t('datasetImport.previewBuild')"
            ><a-button
              class="dd-vector-button flex-center"
              :aria-label="t('datasetImport.generateVectors')"
              disabled
              ><template #icon><ThunderboltOutlined /></template></a-button
          ></a-tooltip>
        </div>
      </div>
    </template>
    <a-form v-else layout="vertical">
      <a-form-item :label="t('datasetImport.format')"
        ><a-input :value="t(`datasetImport.formats.${record.format}`)" disabled
      /></a-form-item>
      <a-form-item :label="t('semanticSearch.scenes')"
        ><a-select
          :value="record.sceneIds"
          mode="multiple"
          :options="scenes"
          :disabled="busy"
          :placeholder="t('semanticSearch.selectScene')"
          @change="handleScenes"
      /></a-form-item>
      <template v-if="vectorAvailable">
        <div class="flex-between items-center gap-12 m-b-16">
          <strong>{{ t("semanticSearch.autoVector") }}</strong
          ><a-switch
            :checked="record.autoVector"
            :disabled="busy"
            @change="handleChange({ autoVector: !record.autoVector })"
          />
        </div>
        <div class="items-center gap-12">
          <a-tag>{{ t("datasetImport.notGenerated") }}</a-tag
          ><a-button @click="handleBuild">{{
            t("semanticSearch.build")
          }}</a-button>
        </div>
      </template>
    </a-form>
  </section>
</template>
<style scoped>
.unified-dataset-settings {
  width: 400px;
  max-width: 100%;
}
.uds-embedded {
  width: 100%;
}
/* 未接入真实向量任务的设计记录只显示未知状态，不制造样例统计。 */
.uds-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 400px);
}
.uds-label {
  color: var(--dm-text-3);
  font-weight: 400;
}
.uds-scene-select {
  width: 400px;
  max-width: 100%;
}
</style>
