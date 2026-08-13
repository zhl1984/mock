<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { useI18n } from "vue-i18n";
import type { CheckboxValueType } from "ant-design-vue/es/checkbox/interface";
import { InfoCircleOutlined } from "@ant-design/icons-vue";

import { getLabelPropertyListApi, type LabelProperty } from "@/api/label";
import {
  type LabelToolAssociation,
  useLabelToolStore,
} from "@/stores/label-tool";

import {
  createToolAssociationDraft,
  syncSelectedToolAssociations,
} from "./label-tool-association";

const props = defineProps<{ open: boolean; labelId: string | number | null }>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();
const { t } = useI18n();
const toolStore = useLabelToolStore();
const properties = ref<LabelProperty[]>([]);
const draft = ref<LabelToolAssociation[]>([]);
const loading = ref(false);
let requestVersion = 0;

// 工具属性编码与国际化键保持集中映射，模板只负责展示。
const toolPropertyTextKeys: Record<string, string> = {
  region: "region",
  long_diameter: "longDiameter",
  short_diameter: "shortDiameter",
  outline: "outline",
  volume: "volume",
  segmentation: "segmentation",
  long_line: "longLine",
  short_line: "shortLine",
  distance: "distance",
  segment_name: "segmentName",
  lobe: "lobe",
};

const selectedValues = computed(() =>
  draft.value.map((item) => item.toolValue),
);

/** 加载当前标签的工具草稿和属性选项，切换标签时丢弃旧草稿。 */
watch(
  () => [props.open, props.labelId] as const,
  async ([open, labelId]) => {
    if (!open || labelId === null) return;
    const version = ++requestVersion;
    draft.value = createToolAssociationDraft(
      toolStore.tools,
      toolStore.getAssociations(labelId),
    );
    loading.value = true;
    try {
      const result = await getLabelPropertyListApi(labelId);
      if (version === requestVersion) properties.value = result;
    } catch {
      if (version === requestVersion) properties.value = [];
    } finally {
      if (version === requestVersion) loading.value = false;
    }
  },
  { immediate: true },
);

/** 将工具多选值同步成完整固定属性关联。 */
function handleToolsChange(values: CheckboxValueType[]): void {
  draft.value = syncSelectedToolAssociations(
    toolStore.tools,
    draft.value,
    values.filter((value): value is string => typeof value === "string"),
  );
}

/** 更新单个工具属性的一对一标签属性映射。 */
function handlePropertyChange(
  toolValue: string,
  code: string,
  propertyId: unknown,
): void {
  const association = draft.value.find((item) => item.toolValue === toolValue);
  const property = association?.properties.find((item) => item.code === code);
  if (property) {
    property.propertyId =
      typeof propertyId === "string" || typeof propertyId === "number"
        ? propertyId
        : null;
  }
}

/** 丢弃草稿并关闭弹窗。 */
function handleCancel(): void {
  emit("update:open", false);
}

/** 保存当前标签的完整工具关联，允许保存空工具列表。 */
function handleSubmit(): void {
  if (props.labelId !== null)
    toolStore.setAssociations(props.labelId, draft.value);
  emit("update:open", false);
}

function toolTextKey(toolValue: string, field: "name" | "description"): string {
  const key =
    toolValue === "lung_segmentation" ? "lungSegmentation" : toolValue;
  return `labelManagement.tools.definitions.${key}.${field}`;
}

/** 返回工具属性对应的国际化键，未知编码保留原值以兼容后续工具。 */
function toolPropertyTextKey(code: string): string {
  return `labelManagement.tools.properties.${toolPropertyTextKeys[code] ?? code}`;
}
</script>

<template>
  <a-modal
    :open="open"
    :title="t('labelManagement.tools.title')"
    :width="720"
    class="label-tool-association-modal"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <p class="ltam-description">{{ t("labelManagement.tools.description") }}</p>
    <div class="ltam-section-title">
      {{ t("labelManagement.tools.sections.definitions") }}
    </div>
    <a-checkbox-group
      class="w-full"
      :value="selectedValues"
      @change="handleToolsChange"
    >
      <div class="ltam-tools-grid w-full">
        <label
          v-for="tool in toolStore.tools"
          :key="tool.value"
          :class="[
            'ltam-tool-option',
            'pointer',
            selectedValues.includes(tool.value) ? 'checked' : '',
          ]"
        >
          <a-checkbox :value="tool.value" />
          <span class="font-bold">{{
            t(toolTextKey(tool.value, "name"))
          }}</span>
          <a-tooltip :title="t(toolTextKey(tool.value, 'description'))">
            <InfoCircleOutlined class="ltam-tool-info-icon" />
          </a-tooltip>
        </label>
      </div>
    </a-checkbox-group>

    <div class="ltam-association-heading">
      <span class="ltam-section-title">{{
        t("labelManagement.tools.sections.associations")
      }}</span>
      <span>{{
        t("labelManagement.tools.selectedCount", { count: draft.length })
      }}</span>
    </div>
    <div v-if="loading" class="ltam-empty">
      {{ t("components.loading.tip") }}
    </div>
    <div v-else class="ltam-associations">
      <article
        v-for="association in draft"
        :key="association.toolValue"
        class="ltam-tool-card"
      >
        <h3>{{ t(toolTextKey(association.toolValue, "name")) }}</h3>
        <p>{{ t(toolTextKey(association.toolValue, "description")) }}</p>
        <div
          v-for="item in association.properties"
          :key="item.code"
          class="ltam-property-row"
        >
          <div>
            <strong>{{ t(toolPropertyTextKey(item.code)) }}</strong
            ><small>{{ item.code }}</small>
          </div>
          <a-select
            :value="item.propertyId ?? undefined"
            :placeholder="t('labelManagement.tools.propertyPlaceholder')"
            allow-clear
            @change="
              (value: unknown) =>
                handlePropertyChange(
                  association.toolValue,
                  item.code,
                  value ?? null,
                )
            "
          >
            <a-select-option
              v-for="property in properties"
              :key="property.id"
              :value="property.id"
              >{{ property.name }}</a-select-option
            >
          </a-select>
        </div>
      </article>
      <div v-if="draft.length === 0" class="ltam-empty">
        {{ t("labelManagement.tools.selectedCount", { count: 0 }) }}
      </div>
    </div>
  </a-modal>
</template>

<style scoped lang="less">
.label-tool-association-modal {
  .ltam-description {
    color: var(--dm-text-3);
  }
  .ltam-section-title {
    margin: 18px 0 12px;
    color: var(--dm-text-2);
    font-weight: 600;
  }
  .ltam-tools-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .ltam-tool-option {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 42px;
    padding: 10px 12px;
    border: 1px solid var(--dm-border-2);
    border-radius: 8px;
    &.checked {
      border-color: var(--dm-primary-border);
    }
  }
  .ltam-association-heading {
    display: flex;
    justify-content: space-between;
    align-items: center;
    color: var(--dm-text-3);
  }
  .ltam-associations {
    max-height: 360px;
    overflow: auto;
  }
  .ltam-tool-card {
    padding: 16px;
    margin-bottom: 12px;
    border: 1px solid var(--dm-border-2);
    border-radius: 8px;
  }
  .ltam-tool-info-icon {
    color: var(--dm-text-3);
    font-size: 14px;
  }
  .ltam-tool-card h3,
  .ltam-tool-card p {
    margin: 0 0 8px;
  }
  .ltam-tool-card p,
  .ltam-property-row small {
    color: var(--dm-text-3);
  }
  .ltam-property-row {
    display: grid;
    grid-template-columns: 180px 1fr;
    gap: 12px;
    align-items: center;
    margin-top: 10px;
  }
  .ltam-property-row div {
    display: flex;
    flex-direction: column;
  }
  .ltam-empty {
    padding: 24px;
    color: var(--dm-text-3);
    text-align: center;
  }
}
</style>
