<script setup lang="ts">
import { inject, onMounted } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useDatasetStore } from "@/stores/dataset";
import CreateDataset from "@/views/dataset-management/components/CreateDataset.vue";

const { t } = useI18n();
const router = useRouter();
const datasetStore = useDatasetStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 返回数据集列表页。 */
function handleCancel(): void {
  void router.push({ name: "dataset-management" });
}

/** 创建任务受理后刷新共享数据并返回列表。 */
async function handleCreated(): Promise<void> {
  try {
    await datasetStore.refresh();
  } catch {
    message.error(t("datasetManagement.error.description"));
  }
  await router.push({ name: "dataset-management" });
}

onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/dataset-management",
      title: t("navigation.menus.datasetManagement"),
    },
    {
      path: "/dataset-management/create",
      title: t("navigation.pages.datasetCreate"),
    },
  ]);
});
</script>

<template>
  <main class="dataset-create-page">
    <CreateDataset @cancel="handleCancel" @created="handleCreated" />
  </main>
</template>

<style scoped lang="less">
.dataset-create-page {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 100%;
}
</style>
