<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  medicalImagingSigns,
  medicalLobes,
  type MedicalNoduleAttributes,
} from "../types";

defineProps<{
  attributes: MedicalNoduleAttributes;
  disabled: boolean;
}>();
const emit = defineEmits<{ change: [patch: MedicalNoduleAttributes] }>();
const { t } = useI18n();
const lobeOptions = computed(() =>
  medicalLobes.map((value) => ({
    value,
    label: t(`medicalWorkbench.noduleAttributes.lobes.${value}`),
  })),
);
const signOptions = computed(() =>
  medicalImagingSigns.map((value) => ({
    value,
    label: t(`medicalWorkbench.noduleAttributes.signs.${value}`),
  })),
);

/** 清空用 null 表示，旧对象缺省值按同一方式回显。 */
function changeMeanCt(value: number | string | null): void {
  if (value === null || (typeof value === "number" && Number.isFinite(value))) {
    emit("change", { meanCtValue: value });
  }
}

/** 平铺单选与2D属性共用控件，更新当前对象保存的肺叶。 */
function changeLobe(value: (typeof medicalLobes)[number]): void {
  emit("change", { lungLobe: value });
}

/** 按模板顺序保存复选值，旧快照无需迁移。 */
function changeSigns(values: Array<string | number | boolean>): void {
  emit("change", {
    imagingSigns: medicalImagingSigns.filter((sign) => values.includes(sign)),
  });
}
</script>

<template>
  <label class="adp-field">
    <span>{{ t("medicalWorkbench.noduleAttributes.meanCtValue") }}</span>
    <a-input-number
      :value="attributes.meanCtValue ?? undefined"
      :controls="false"
      :disabled="disabled"
      :aria-label="t('medicalWorkbench.noduleAttributes.meanCtValue')"
      @change="changeMeanCt"
    />
  </label>
  <fieldset class="adp-fieldset">
    <legend>{{ t("medicalWorkbench.noduleAttributes.lungLobe") }}</legend>
    <a-radio-group
      :value="attributes.lungLobe ?? undefined"
      :disabled="disabled"
      @update:value="changeLobe"
    >
      <a-radio
        v-for="option in lobeOptions"
        :key="option.value"
        class="adp-option font-xs"
        :value="option.value"
      >
        {{ option.label }}
      </a-radio>
    </a-radio-group>
  </fieldset>
  <fieldset class="adp-fieldset">
    <legend>{{ t("medicalWorkbench.noduleAttributes.imagingSigns") }}</legend>
    <a-checkbox-group
      :value="attributes.imagingSigns ?? []"
      :disabled="disabled"
      @change="changeSigns"
    >
      <a-checkbox
        v-for="option in signOptions"
        :key="option.value"
        class="adp-option font-xs"
        :value="option.value"
      >
        {{ option.label }}
      </a-checkbox>
    </a-checkbox-group>
  </fieldset>
</template>
