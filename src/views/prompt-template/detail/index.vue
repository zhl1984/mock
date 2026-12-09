<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import BasicInformation from "@/views/prompt-template/components/BasicInformation.vue";
import TestSample from "@/views/prompt-template/components/TestSample.vue";
import {
  createPromptTemplateApi,
  getPromptTemplateDetailApi,
  updatePromptTemplateApi,
  type PromptTemplatePayload,
  type AnnotationStructureModel,
} from "@/api/prompt-template";
import { optimizePromptApi } from "@/api/prompt-template";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { usePromptTemplateStore } from "@/stores/prompt-template";

const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = usePromptTemplateStore();
const formRef = ref<InstanceType<typeof BasicInformation>>();
const loading = ref(false);
const loadFailed = ref(false);
const submitting = ref(false);
const optimizing = ref(false);
const approvedContent = ref<string>();
const annotationStructure = ref<AnnotationStructureModel>();
const structureDisplay = computed(() =>
  needsOptimization.value ? undefined : annotationStructure.value,
);
const needsOptimization = computed(
  () =>
    approvedContent.value !== model.value.content.replace(/\s+/g, " ").trim(),
);
const saveDisabled = computed(
  () => locked.value || optimizing.value || needsOptimization.value,
);
let optimizationController: AbortController | undefined;
const isCreate = computed(() => route.name === "prompt-template-create");
const locked = computed(
  () => loading.value || submitting.value || loadFailed.value,
);
// 草稿是详情副本；用户取消或校验失败均不改变共享集合。
const model = ref<PromptTemplatePayload>({
  name: "",
  types: [],
  content: "",
  description: "",
});
/** Set the complete secondary-page breadcrumb. */
function setBreadcrumb(): void {
  setLayoutPath?.(() => [
    { path: "/prompt-template", title: t("promptTemplate.title") },
    { path: route.fullPath, title: t(String(route.meta.titleKey)) },
  ]);
}
// 复用详情组件时也同步面包屑；post 确保主布局已完成默认路径重置。
watch(() => route.fullPath, setBreadcrumb, { immediate: true, flush: "post" });
let requestId = 0;
/** 路由变更时重置草稿并读取详情，仅接纳最新路由对应的返回值。 */
async function loadDetail() {
  optimizationController?.abort();
  optimizationController = undefined;
  optimizing.value = false;
  approvedContent.value = undefined;
  annotationStructure.value = undefined;
  const current = ++requestId;
  Object.assign(model.value, {
    name: "",
    types: [],
    content: "",
    description: "",
  });
  formRef.value?.clearValidate();
  loadFailed.value = false;
  loading.value = !isCreate.value;
  // 新建页不读取详情，避免将旧编辑数据带入新草稿。
  if (isCreate.value) return;
  try {
    const detail = await getPromptTemplateDetailApi(String(route.params.id));
    if (current !== requestId) return;
    Object.assign(model.value, {
      name: detail.name,
      types: [...detail.types],
      content: detail.content,
      description: detail.description,
    });
    // 编辑加载的已保存正文视为已校验，空白变化不使校验失效。
    annotationStructure.value = detail.annotationStructure;
    approvedContent.value = detail.content.replace(/\s+/g, " ").trim();
  } catch (error) {
    // 用户快速切换记录时不展示过期请求的失败提示。
    if (current !== requestId) return;
    loadFailed.value = true;
    message.error(
      error instanceof Error ? error.message : t("promptTemplate.loadFailed"),
    );
  } finally {
    if (current === requestId) loading.value = false;
  }
}
/** 取消回到父列表，保留列表实例及搜索筛选状态。 */
function handleCancel() {
  void router.push({ name: "prompt-template" });
}
/** 先校验后提交，失败保留草稿；成功后整体刷新共享集合并返回列表。 */
async function handleSave() {
  if (saveDisabled.value) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  submitting.value = true;
  try {
    const payload: PromptTemplatePayload = {
      name: model.value.name.trim(),
      types: [...model.value.types],
      content: model.value.content,
      description: model.value.description,
      annotationStructure: annotationStructure.value,
    };
    if (isCreate.value) await createPromptTemplateApi(payload);
    else await updatePromptTemplateApi(String(route.params.id), payload);
    await store.refresh();
    message.success(t("promptTemplate.saveSuccess"));
    await router.push({ name: "prompt-template" });
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("promptTemplate.saveFailed"),
    );
  } finally {
    submitting.value = false;
  }
}
watch(() => route.fullPath, loadDetail, { immediate: true });
/** Validate the current draft before testing. */
/** Mandatory AI pass: apply response directly, no optional approval step. */
async function handleOptimize() {
  if (locked.value || optimizing.value || !model.value.content.trim()) return;
  const controller = new AbortController();
  optimizationController = controller;
  optimizing.value = true;
  const content = model.value.content;
  try {
    const result = await optimizePromptApi(content, controller.signal);
    if (controller.signal.aborted || optimizationController !== controller)
      return;
    model.value.content = result.content;
    annotationStructure.value = result.annotationStructure;
    approvedContent.value = result.content.replace(/\s+/g, " ").trim();
  } catch (error) {
    if (!controller.signal.aborted)
      message.error(
        error instanceof Error ? error.message : t("promptTemplate.ai.failed"),
      );
  } finally {
    if (optimizationController === controller) optimizing.value = false;
  }
}
onBeforeUnmount(() => optimizationController?.abort());
async function validateTest() {
  await formRef.value?.validate(["content"]);
}
</script>

<template>
  <div class="prompt-template-detail flex-column">
    <div class="ptd-panels flex-1 pd-20">
      <section class="ptd-basic">
        <h3 class="ptd-heading">
          {{ t("promptTemplate.form.basic") }}
        </h3>
        <a-spin :spinning="loading"
          ><BasicInformation
            ref="formRef"
            v-model="model"
            :locked="locked"
            ai-enabled
            :optimizing="optimizing"
            :needs-optimization="needsOptimization"
            :annotation-structure="structureDisplay"
            @optimize="handleOptimize"
        /></a-spin>
        <a-button v-if="loadFailed" @click="loadDetail">{{
          t("promptTemplate.actions.retry")
        }}</a-button>
      </section>
      <section class="ptd-test">
        <TestSample
          :key="route.fullPath"
          :draft="model"
          :disabled="locked"
          :validate="validateTest"
          :can-execute="
            !optimizing && !needsOptimization && !!model.content.trim()
          "
        />
      </section>
    </div>
    <footer class="ptd-footer flex gap-12 pd-x-20 pd-y-12">
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        :disabled="saveDisabled"
        @click="handleSave"
        >{{ t("promptTemplate.actions.confirm") }}</a-button
      >
      <a-button size="large" :disabled="submitting" @click="handleCancel">{{
        t("promptTemplate.actions.cancel")
      }}</a-button>
    </footer>
  </div>
</template>
<style scoped>
.prompt-template-detail {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.ptd-panels {
  display: flex;
  flex-direction: column;
  overflow: auto;
  min-height: 0;
}
.ptd-basic {
  min-width: 0;
  overflow: visible;
  flex-shrink: 0;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.ptd-test {
  flex-shrink: 0;
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.ptd-heading {
  margin: 0 0 16px;
  color: var(--dm-text);
}
.ptd-footer {
  border-top: 1px solid var(--dm-border);
  flex-shrink: 0;
  background: var(--dm-bg-container);
}
.ptd-footer :deep(.ant-btn) {
  min-width: 90px;
}
</style>
