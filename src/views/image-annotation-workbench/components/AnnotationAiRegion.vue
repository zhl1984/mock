<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button, InputNumber } from "ant-design-vue";
import { BorderOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import {
  isAiRegionValid,
  type AiRegion,
} from "@/api/image-annotation-assistance";

const props = defineProps<{
  value?: AiRegion;
  imageWidth: number;
  imageHeight: number;
  disabled: boolean;
  picking: boolean;
}>();
const emit = defineEmits<{
  "update:value": [value: AiRegion | undefined];
  invalid: [value: boolean];
  pick: [];
}>();
const { t } = useI18n();
const fields = ["x", "y", "width", "height"] as const;
const values = ref<Array<number | undefined>>([
  undefined,
  undefined,
  undefined,
  undefined,
]);
const invalid = ref(false);
const inputs = computed(() =>
  fields.map((key, index) => ({
    key,
    value: values.value[index],
    label: t(`imageAnnotationAi.regionFields.${key}`),
  })),
);

/** 保留未填完的像素草稿，不把半个关注区域误当成整图提交。 */
function handleUpdate(index: number, value: number | string): void {
  values.value[index] = typeof value === "number" ? value : undefined;
  const [x, y, width, height] = values.value;
  const empty = values.value.every((item) => item === undefined);
  const complete = values.value.every(
    (item) => typeof item === "number" && Number.isFinite(item),
  );
  const region = {
    x: (Number(x) / props.imageWidth) * 100,
    y: (Number(y) / props.imageHeight) * 100,
    width: (Number(width) / props.imageWidth) * 100,
    height: (Number(height) / props.imageHeight) * 100,
  };
  invalid.value = !empty && (!complete || !isAiRegionValid(region));
  emit("invalid", invalid.value);
  if (empty || !invalid.value) emit("update:value", empty ? undefined : region);
}
/** 清除同时撤销无效的输入草稿和画布选区。 */
function handleClear(): void {
  values.value = [undefined, undefined, undefined, undefined];
  invalid.value = false;
  emit("invalid", false);
  emit("update:value", undefined);
}
/** 画布框选使用百分比；显示时转换为原图像素，保持缩放前后含义一致。 */
watch(
  () => [props.value, props.imageWidth, props.imageHeight] as const,
  () => {
    const region = props.value;
    values.value = region
      ? [
          (region.x * props.imageWidth) / 100,
          (region.y * props.imageHeight) / 100,
          (region.width * props.imageWidth) / 100,
          (region.height * props.imageHeight) / 100,
        ].map((value) => Math.round(value * 100) / 100)
      : [undefined, undefined, undefined, undefined];
    invalid.value = false;
    emit("invalid", false);
  },
  { immediate: true },
);
</script>

<template>
  <div class="annotation-ai-region">
    <label class="atp-label font-sm">{{ t("imageAnnotationAi.region") }}</label>
    <div class="air-inputs">
      <InputNumber
        v-for="(input, index) in inputs"
        :key="input.key"
        :value="input.value"
        :aria-label="input.label"
        :placeholder="input.label"
        :controls="false"
        :min="0"
        :precision="2"
        :disabled="disabled"
        :status="invalid ? 'error' : undefined"
        class="font-sm"
        @update:value="handleUpdate(index, $event)"
      />
      <Button
        :type="picking ? 'primary' : 'default'"
        :disabled="disabled"
        :title="t('imageAnnotationAi.pickRegion')"
        :aria-label="t('imageAnnotationAi.pickRegion')"
        @click="emit('pick')"
        ><BorderOutlined
      /></Button>
      <Button type="link" :disabled="disabled" @click="handleClear">{{
        t("imageAnnotationAi.clear")
      }}</Button>
    </div>
    <span v-if="invalid" class="air-error font-sm" role="alert">{{
      t("imageAnnotationAi.regionError")
    }}</span>
  </div>
</template>

<style scoped>
.annotation-ai-region {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 8px;
}
.air-inputs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)) 32px auto;
  gap: 8px;
}
.air-inputs :deep(.ant-input-number) {
  width: 100%;
  min-width: 0;
}
.air-inputs :deep(.ant-input-number-input) {
  padding: 0 6px;
}
.air-inputs :deep(.ant-btn) {
  padding: 0 6px;
}
.air-error {
  color: var(--dm-error, #ff4d4f);
}
</style>
