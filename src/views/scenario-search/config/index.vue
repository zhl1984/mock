<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { useI18n } from "vue-i18n";
import { message, type FormInstance } from "ant-design-vue";
import type { Rule } from "ant-design-vue/es/form";
import {
  defaultSearchConfig,
  getSearchConfig,
  promptOptions,
  recallOptions,
  saveSearchConfig,
} from "@/api/scenario-search";
const { t } = useI18n();
const router = useRouter();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
// 从当前路由构造完整路径，直接打开配置页时也能返回检索页。
onMounted(() => {
  const parent = router.resolve({ name: "scenario-search" });
  void setBreadcrumb?.((_previous, current) => [
    { title: t(parent.meta.titleKey ?? ""), path: parent.fullPath },
    { title: t(current.meta.titleKey ?? ""), path: current.fullPath },
  ]);
});
/** 取当前配置页的字段文案。 */
const label = (key: string) => t("scenarioSearch.settings." + key);
const model = ref(defaultSearchConfig());
const form = ref<FormInstance>();
const saving = ref(false);
const configId = ref<number | null>();
const rules = computed<Record<string, Rule[]>>(() => {
  const score: Rule = {
    type: "number",
    required: true,
    min: 0,
    max: 1,
    message: label("scoreRange"),
  };
  return {
    retention: [
      {
        type: "integer",
        required: true,
        min: 1,
        max: 30,
        message: label("daysRange"),
      },
    ],
    similarity: [score],
    relevance: [score],
    recall: [{ required: true, message: label("chooseRecall") }],
    prompt: [{ required: model.value.multimodal, message: label("choose") }],
  };
});
/** 加载编辑快照，后续编辑在保存前仅影响当前表单。 */
onMounted(async () => {
  try {
    const data = await getSearchConfig();
    model.value = data.config;
    configId.value = data.id;
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("scenarioSearch.error"),
    );
  }
});
/** 恢复示例默认值并清除上一轮字段校验。 */
function handleReset() {
  model.value = { ...defaultSearchConfig(), prompt: model.value.prompt };
  form.value?.clearValidate();
}
/** 表单校验通过后提交，避免用户重复点击保存。 */
async function handleSave() {
  if (saving.value || configId.value === undefined) return;
  saving.value = true;
  try {
    await saveSearchConfig(configId.value, model.value);
    message.success(label("saved"));
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("scenarioSearch.error"),
    );
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <div class="scenario-search-config secondary-form-page flex-column">
    <a-form
      id="scene-config-form"
      ref="form"
      layout="vertical"
      size="middle"
      class="secondary-form-body flex-1 pd-y-24"
      :model="model"
      :rules="rules"
      @finish="handleSave"
    >
      <section>
        <h2 class="font-md m-t-0 m-b-12">{{ $t("scenarioSearch.history") }}</h2>
        <a-form-item
          class="secondary-form-field"
          name="retention"
          :label="label('retention')"
          ><a-input-number
            v-model:value="model.retention"
            class="w-full"
            :min="1"
            :max="30"
            :precision="0"
        /></a-form-item>
      </section>
      <section>
        <h2 class="font-md m-t-0 m-b-12 pd-t-20">{{ label("vector") }}</h2>
        <div class="ssc-grid secondary-form-field--double">
          <a-form-item name="similarity" :label="label('similarity')"
            ><a-input-number
              v-model:value="model.similarity"
              class="w-full"
              :min="0"
              :max="1"
              :step="0.01"
              :precision="2"
          /></a-form-item>
          <a-form-item :label="label('deduplicate')"
            ><a-switch v-model:checked="model.deduplicate"
          /></a-form-item>
        </div>
      </section>
      <section>
        <h2 class="font-md m-t-0 m-b-12">{{ label("rerank") }}</h2>
        <div class="ssc-grid secondary-form-field--double">
          <a-form-item name="relevance" :label="label('relevance')"
            ><a-input-number
              v-model:value="model.relevance"
              class="w-full"
              :min="0"
              :max="1"
              :step="0.01"
              :precision="2"
          /></a-form-item>
          <a-form-item name="recall" :label="label('recall')"
            ><a-select
              v-model:value="model.recall"
              popup-class-name="ssc-options"
              :options="recallOptions"
          /></a-form-item>
          <a-form-item :label="label('multimodal')"
            ><a-switch v-model:checked="model.multimodal"
          /></a-form-item>
          <a-form-item
            v-if="model.multimodal"
            name="prompt"
            :label="label('prompt')"
            ><a-select
              v-model:value="model.prompt"
              popup-class-name="ssc-options"
              :options="promptOptions"
              :placeholder="label('choose')"
          /></a-form-item>
        </div></section
    ></a-form>
    <footer class="secondary-form-footer flex gap-8 pd-y-12">
      <a-button
        form="scene-config-form"
        html-type="submit"
        size="large"
        type="primary"
        :disabled="configId === undefined"
        :loading="saving"
        >{{ label("save") }}</a-button
      ><a-button size="large" :disabled="saving" @click="handleReset">{{
        label("reset")
      }}</a-button>
    </footer>
  </div>
</template>
<style scoped>
.scenario-search-config h2 {
  font-weight: 600;
  color: var(--dm-text);
}
.scenario-search-config :deep(.ant-input-number-input),
.scenario-search-config :deep(.ant-select-selector),
:global(.ssc-options .ant-select-item) {
  font-size: 0.14rem;
}
.scenario-search-config {
  background: var(--dm-bg-container);
  container-type: inline-size;
}
.secondary-form-body {
  overflow-y: auto;
}
.secondary-form-body section + section {
  margin-top: 20px;
}
.ssc-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
}
.secondary-form-footer {
  border-top: 1px solid var(--dm-border-2);
}
@container (max-width:560px) {
  .ssc-grid {
    grid-template-columns: 1fr;
  }
}
</style>
