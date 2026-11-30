<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import { CloseCircleOutlined } from "@ant-design/icons-vue";
import {
  getAttributeSyncFields,
  type AttributeSyncField,
  type AttributeSyncOptions,
} from "../attributeSync";
import type { ImageAnnotationResult } from "../types";

const props = defineProps<{
  open: boolean;
  result: ImageAnnotationResult;
  currentFrame: number;
  totalFrames: number;
  light?: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{
  cancel: [];
  confirm: [options: AttributeSyncOptions];
}>();
const { t } = useI18n();
const size = ref(true);
const attributes = ref<AttributeSyncField[]>([]);
const startFrame = ref<number | null>(null);
const endFrame = ref<number | null>(null);
const attempted = ref(false);
const fields = computed(() => getAttributeSyncFields(props.result.label));
const canSyncSize = computed(() => props.result.shape !== "point");
const rangeValid = computed(
  () =>
    Number.isSafeInteger(startFrame.value) &&
    Number.isSafeInteger(endFrame.value) &&
    startFrame.value !== null &&
    endFrame.value !== null &&
    startFrame.value >= 1 &&
    endFrame.value <= props.totalFrames &&
    startFrame.value <= endFrame.value,
);
const hasSelection = computed(
  () => (size.value && canSyncSize.value) || attributes.value.length > 0,
);
const modalClass = computed(
  () =>
    `designer-modal iaw-attribute-sync-modal${props.light ? " designer-modal--light" : ""}`,
);
// 浮层挂载到body，显式提供主题保证数字框和复选框在深色模式可辨识。
const controlTheme = computed(() => ({
  algorithm: props.light ? theme.defaultAlgorithm : theme.darkAlgorithm,
  token: {
    colorPrimary: "#1677ff",
    fontFamily: "Avenir, Helvetica, Arial, sans-serif",
  },
}));

// 每次打开以当前帧为来源，取消过的配置不污染下一次同步。
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    size.value = canSyncSize.value;
    attributes.value = [...fields.value];
    startFrame.value = props.currentFrame;
    endFrame.value = props.totalFrames;
    attempted.value = false;
  },
  { immediate: true },
);

/** 同步帧范围数字输入，将清空后的值收窄为 null。 */
function handleFrameChange(
  target: "start" | "end",
  value: string | number | null,
): void {
  const next = typeof value === "number" ? value : null;
  if (target === "start") startFrame.value = next;
  else endFrame.value = next;
}
/** 一键选择全序列，仍允许用户随后手工缩小范围。 */
function handleAllFrames(): void {
  startFrame.value = 1;
  endFrame.value = props.totalFrames;
}
/** 校验通过才发出配置；由页面一次提交全部目标帧并记录撤销历史。 */
function handleConfirm(): void {
  attempted.value = true;
  if (props.busy || !rangeValid.value || !hasSelection.value) return;
  emit("confirm", {
    startFrame: startFrame.value!,
    endFrame: endFrame.value!,
    size: size.value && canSyncSize.value,
    attributes: [...attributes.value],
  });
}
</script>

<template>
  <a-config-provider :theme="controlTheme">
    <a-modal
      :open="open"
      :title="t('imageAnnotationSync.title')"
      :wrap-class-name="modalClass"
      :width="480"
      :ok-text="t('imageAnnotationSettings.confirm')"
      :cancel-text="t('common.cancel')"
      :confirm-loading="busy"
      :cancel-button-props="{ disabled: busy }"
      :mask-closable="false"
      :closable="!busy"
      :keyboard="!busy"
      centered
      @ok="handleConfirm"
      @cancel="emit('cancel')"
    >
      <template #closeIcon><CloseCircleOutlined /></template>
      <a-form layout="vertical" class="ias-form">
        <a-form-item
          :label="t('imageAnnotationSync.data')"
          :validate-status="attempted && !hasSelection ? 'error' : undefined"
          :help="
            attempted && !hasSelection
              ? t('imageAnnotationSync.selectionError')
              : undefined
          "
        >
          <div class="ias-data">
            <a-checkbox
              v-if="canSyncSize"
              v-model:checked="size"
              :disabled="busy"
            >
              {{ t("imageAnnotationSync.size") }}
            </a-checkbox>
            <a-checkbox-group
              v-model:value="attributes"
              class="ias-attributes"
              :disabled="busy"
            >
              <a-checkbox v-for="field in fields" :key="field" :value="field">
                {{ t(`imageAnnotationSettings.fields.${field}`) }}
              </a-checkbox>
            </a-checkbox-group>
          </div>
        </a-form-item>
        <a-form-item
          :label="t('imageAnnotationSync.range')"
          :validate-status="attempted && !rangeValid ? 'error' : undefined"
          :help="
            attempted && !rangeValid
              ? t('imageAnnotationSync.rangeError', { total: totalFrames })
              : undefined
          "
        >
          <div class="ias-range">
            <a-input-number
              :value="startFrame ?? undefined"
              :aria-label="t('imageAnnotationSync.startFrame')"
              :min="1"
              :max="totalFrames"
              :disabled="busy"
              :controls="false"
              @update:value="handleFrameChange('start', $event)"
            />
            <span>{{ t("imageAnnotationSync.to") }}</span>
            <a-input-number
              :value="endFrame ?? undefined"
              :aria-label="t('imageAnnotationSync.endFrame')"
              :min="1"
              :max="totalFrames"
              :disabled="busy"
              :controls="false"
              @update:value="handleFrameChange('end', $event)"
            />
            <span>{{ t("imageAnnotationSync.frame") }}</span>
            <a-button type="link" :disabled="busy" @click="handleAllFrames">
              {{ t("imageAnnotationSync.allFrames") }}
            </a-button>
          </div>
        </a-form-item>
      </a-form>
    </a-modal>
  </a-config-provider>
</template>

<style lang="less">
.iaw-attribute-sync-modal {
  .ant-modal .ant-modal-title {
    font-size: 18px;
    font-weight: 600;
  }
  .ant-modal .ant-modal-body {
    padding: 24px;
  }
  .ant-modal .ias-form .ant-form-item {
    margin-bottom: 24px;
  }
  .ant-modal .ias-form .ant-form-item:last-child {
    margin-bottom: 0;
  }
  .ias-data {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    .ant-checkbox-wrapper {
      margin-inline-start: 0;
    }
  }
  .ias-attributes {
    display: contents;
  }
  .ias-range {
    display: flex;
    gap: 10px;
    align-items: center;
    .ant-input-number {
      min-width: 0;
      width: 90px;
      flex: 1;
    }
    .ant-btn-link {
      min-width: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--wdm-primary);
    }
  }
}
</style>
