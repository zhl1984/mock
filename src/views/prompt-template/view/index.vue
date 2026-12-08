<script setup lang="ts">
import { inject, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import BasicInformation from "@/views/prompt-template/components/BasicInformation.vue";
import {
  getPromptTemplateDetailApi,
  type PromptTemplatePayload,
} from "@/api/prompt-template";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const model = ref<PromptTemplatePayload>({
  name: "",
  types: [],
  content: "",
  description: "",
});
const loading = ref(false);
const failed = ref(false);
let requestId = 0;
/** 查看仅加载独立详情，不实例化测试面板或保存流程。 */
async function loadDetail() {
  const current = ++requestId;
  loading.value = true;
  failed.value = false;
  try {
    const detail = await getPromptTemplateDetailApi(String(route.params.id));
    if (current !== requestId) return;
    model.value = {
      name: detail.name,
      types: [...detail.types],
      content: detail.content,
      description: detail.description,
    };
  } catch (error) {
    if (current !== requestId) return;
    failed.value = true;
    message.error(
      error instanceof Error ? error.message : t("promptTemplate.loadFailed"),
    );
  } finally {
    if (current === requestId) loading.value = false;
  }
}
/** 查看页保留返回列表的完整二级面包屑。 */
function updateBreadcrumb() {
  setBreadcrumb?.(() => [
    { path: "/prompt-template", title: t("promptTemplate.title") },
    { path: route.fullPath, title: t("promptTemplate.viewTitle") },
  ]);
}
/** 返回父列表，保留其查询状态。 */
function handleCancel() {
  void router.push({ name: "prompt-template" });
}
watch(() => route.fullPath, loadDetail, { immediate: true });
watch(() => route.fullPath, updateBreadcrumb, {
  immediate: true,
  flush: "post",
});
// 退出查看后使未完成的详情请求失效。
onBeforeUnmount(() => {
  requestId += 1;
});
</script>
<template>
  <div class="prompt-template-view flex-column">
    <div class="ptv-body flex-1 pd-24">
      <a-spin :spinning="loading"
        ><BasicInformation v-model="model" locked /></a-spin
      ><a-button v-if="failed" @click="loadDetail">{{
        t("promptTemplate.actions.retry")
      }}</a-button>
    </div>
    <footer class="ptv-footer pd-x-24 pd-y-16">
      <a-button size="large" @click="handleCancel">{{
        t("promptTemplate.actions.cancel")
      }}</a-button>
    </footer>
  </div>
</template>
<style scoped>
.prompt-template-view {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.ptv-body {
  min-height: 0;
  overflow: auto;
}
.ptv-footer {
  border-top: 1px solid var(--dm-border);
  flex-shrink: 0;
}
.ptv-footer :deep(.ant-btn) {
  min-width: 90px;
}
</style>
