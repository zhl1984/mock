<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { ScenarioDesign } from "@/api/scenario-design";
import {
  getMultimodalPromptTemplate,
  SCENE_PROMPT_MAX_LENGTH,
} from "@/api/semantic-search/scene-prompts";
import { useSearchText } from "@/views/semantic-search/useText";
const props = defineProps<{
  scenes: Pick<ScenarioDesign, "id" | "name">[];
  disabled?: boolean;
}>();
const prompts = defineModel<Record<string, string>>({ default: () => ({}) });
const { tr } = useSearchText();
const sceneId = ref<number>();
const defaultPrompt = ref("");
const loading = ref(false);
const error = ref("");
let request = 0;
const options = computed(() =>
  props.scenes.map((scene) => ({ value: scene.id, label: scene.name })),
);
const key = computed(() =>
  sceneId.value === undefined ? undefined : String(sceneId.value),
);
const text = computed({
  get: () =>
    key.value === undefined
      ? ""
      : (prompts.value[key.value] ?? defaultPrompt.value),
  set: (value: string) => {
    if (key.value !== undefined)
      prompts.value = { ...prompts.value, [key.value]: value };
  },
});
const customized = computed(
  () => key.value !== undefined && Object.hasOwn(prompts.value, key.value),
);
const invalid = computed(
  () =>
    customized.value &&
    (!text.value.trim() || text.value.length > SCENE_PROMPT_MAX_LENGTH),
);
const inputDisabled = computed(
  () =>
    !!props.disabled ||
    key.value === undefined ||
    loading.value ||
    !!error.value,
);

/** 读取已部署模板；失败明确展示，不用本地另一套提示词冒充当前服务。 */
async function loadTemplate(): Promise<void> {
  const current = ++request;
  loading.value = true;
  error.value = "";
  try {
    const result = await getMultimodalPromptTemplate();
    if (current === request) defaultPrompt.value = result.prompt;
  } catch (cause: unknown) {
    if (current === request)
      error.value =
        cause instanceof Error ? cause.message : tr("scenePromptLoadFailed");
  } finally {
    if (current === request) loading.value = false;
  }
}
/** 恢复只移除当前场景覆盖，其他场景未保存草稿不受影响。 */
function restoreDefault(): void {
  if (!key.value || inputDisabled.value) return;
  const next = { ...prompts.value };
  delete next[key.value];
  prompts.value = next;
}
watch(
  () => props.scenes,
  (scenes) => {
    if (!scenes.some((scene) => scene.id === sceneId.value))
      sceneId.value = scenes[0]?.id;
  },
  { immediate: true },
);
void loadTemplate();
onBeforeUnmount(() => {
  request++;
});
</script>
<template>
  <section class="scene-prompt-editor">
    <a-form-item :label="tr('multimodalPromptScene')">
      <a-select
        v-model:value="sceneId"
        class="spe-scene"
        :options="options"
        :placeholder="tr('scenePromptPlaceholder')"
        :aria-label="tr('multimodalPromptScene')"
        :disabled="disabled"
      />
    </a-form-item>
    <a-form-item
      class="spe-prompt-field"
      :label="tr('multimodalScenePrompt')"
      :validate-status="invalid ? 'error' : undefined"
      :help="invalid ? tr('scenePromptInvalid') : undefined"
    >
      <a-alert
        v-if="error"
        type="error"
        :message="error"
        show-icon
        class="m-b-12"
        ><template #action
          ><a-button size="small" @click="loadTemplate">{{
            tr("retry")
          }}</a-button></template
        ></a-alert
      >
      <a-textarea
        v-model:value="text"
        :aria-label="tr('multimodalScenePrompt')"
        :disabled="inputDisabled"
        :maxlength="SCENE_PROMPT_MAX_LENGTH"
        :show-count="true"
        :rows="10"
        class="spe-prompt"
      />
      <a-button
        class="m-t-12"
        size="small"
        :aria-label="tr('scenePromptRestore')"
        :disabled="inputDisabled || !customized"
        @click="restoreDefault"
        >{{ tr("scenePromptRestore") }}</a-button
      >
    </a-form-item>
  </section>
</template>
<style scoped>
/* 与上方地址及模型共用宽度与间距，右边缘对齐模型框、不包含测试按钮。 */
.scene-prompt-editor
  .ant-form-item.spe-prompt-field
  :deep(.ant-form-item-control-input-content) {
  /* Ant默认flex:auto会把计算宽度继续拉满，禁止增长才能对齐上方两框。 */
  flex: 0 1 auto;
  width: calc(
    var(--sset-input-width, 400px) + var(--sset-service-gap, 16px) +
      var(--sset-input-width, 400px)
  );
  max-width: 100%;
}
.spe-scene {
  width: 400px;
  max-width: 100%;
}
.spe-prompt {
  resize: vertical;
}
</style>
