<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { ApiOutlined } from "@ant-design/icons-vue";
import EditModelModal, { type EditModelForm } from "./EditModelModal.vue";
import {
  testGenerationConnection,
  testMultimodalConnection,
  testRerankerConnection,
  testVectorConnection,
  type ConnectionTest,
} from "@/api/semantic-search";
import { useSearchText } from "@/views/semantic-search/useText";
import { type SearchModelDraft, type SearchModelId } from "../search-models";

const props = defineProps<{
  modelId: SearchModelId;
  initial: SearchModelDraft;
  readonly: boolean;
  submitting: boolean;
}>();
const emit = defineEmits<{ save: [SearchModelDraft]; cancel: [] }>();
const { t } = useI18n();
const { tr } = useSearchText();
const { modelId } = props;
const searchDetails = {
  designers: props.initial.designers ?? [],
  purpose: props.initial.description ?? "",
};
const draft = ref({ ...props.initial });
const testing = ref(false);
const testResult = ref<{ ok: boolean; text: string }>();
let revision = 0;
const vector = modelId === "search-vector";
const addressRequired = computed(() => vector || draft.value.enabled);
const disabled = computed(() => props.readonly || props.submitting);

// 地址改动使由旧服务返回的模型身份和探针结果失效。
watch(
  () => draft.value.endpoint,
  () => {
    draft.value.model = "";
    revision++;
    testResult.value = undefined;
  },
  { flush: "sync" },
);
onBeforeUnmount(() => {
  revision++;
});

/** 按当前服务调用原有真实探针，并拒绝已过期的结果。 */
async function handleTest() {
  const endpoint = draft.value.endpoint.trim();
  if (!endpoint || testing.value || disabled.value) return;
  const current = revision;
  // 探针临时调用模型，服务启停状态由列表单独保存。
  const config = { endpoint, model: "", enabled: true };
  const probe = {
    "search-vector": () => testVectorConnection(endpoint),
    "search-generation": () => testGenerationConnection(endpoint),
    "search-multimodal": () => testMultimodalConnection(config),
    "search-reranker": () => testRerankerConnection(config),
  }[modelId];
  testing.value = true;
  testResult.value = undefined;
  try {
    const result: ConnectionTest = await probe();
    if (current !== revision) return;
    if (!result?.ok) throw new Error(tr("failed"));
    draft.value.model = result.model ?? "";
    testResult.value = {
      ok: true,
      text: vector
        ? tr(result.model ? "vectorModelTestPassed" : "vectorTestPassed", {
            model: result.model ?? "",
            dimension: result.dimension ?? 0,
          })
        : tr(`${modelId.slice(7)}TestPassed`, {
            model: result.model ?? "",
            elapsedMs: result.elapsedMs ?? 0,
          }),
    };
  } catch (error: unknown) {
    if (current === revision)
      testResult.value = {
        ok: false,
        text: error instanceof Error ? error.message : tr("failed"),
      };
  } finally {
    testing.value = false;
  }
}

/** 模型页只提交接入信息。 */
function handleSave(form: EditModelForm) {
  if (disabled.value || testing.value) return;
  if (addressRequired.value && !draft.value.endpoint.trim()) {
    message.warning(t("modelConfig.connectModal.requiredEndpoint"));
    return;
  }
  emit("save", {
    ...draft.value,
    designers: [...form.designers],
    description: form.purpose,
  });
}
</script>

<template>
  <EditModelModal
    page
    search-service
    :search-model-name="draft.model"
    :search-details="searchDetails"
    :model="null"
    :open="true"
    :readonly="readonly"
    :submitting="submitting"
    :confirm-disabled="testing"
    @submit="handleSave"
    @update:open="emit('cancel')"
  >
    <template #endpoint>
      <a-form-item
        class="smf-wide"
        :label="t('modelConfig.connectModal.endpoint')"
        :required="addressRequired"
      >
        <div class="smf-endpoint">
          <a-input
            v-model:value="draft.endpoint"
            size="large"
            :disabled="disabled"
            :placeholder="t('modelConfig.connectModal.endpointPlaceholder')"
          />
          <a-tooltip v-if="!readonly" :title="tr('serviceTest')">
            <a-button
              size="large"
              :aria-label="tr('serviceTest')"
              :loading="testing"
              :disabled="disabled || !draft.endpoint.trim()"
              @click="handleTest"
            >
              <template #icon><ApiOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
        <div
          v-if="testResult"
          role="status"
          class="m-t-8"
          :class="testResult.ok ? 'smf-success' : 'smf-error'"
        >
          {{ testResult.text }}
        </div>
      </a-form-item>
    </template>
  </EditModelModal>
</template>

<style scoped>
.ant-form-item.smf-wide :deep(.ant-form-item-control-input-content) {
  width: 100%;
  max-width: 816px;
}
.smf-endpoint {
  display: flex;
  align-items: center;
  gap: 8px;
}
.smf-endpoint :deep(.ant-input) {
  min-width: 0;
}
.smf-endpoint :deep(.ant-btn) {
  flex-shrink: 0;
}
.smf-success {
  color: var(--dm-success);
}
.smf-error {
  color: var(--dm-error);
}
</style>
