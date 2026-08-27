<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { LinkOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

import type { LabelAttribute } from "@/api/label";
import { type AnnotationTool, useLabelToolStore } from "@/stores/label-tool";

import {
  createPropertyToolDraft,
  normalizePropertyToolAssociations,
  type PropertyToolDraftItem,
  updatePropertyToolCode,
} from "./label-property-tool-association";

type PropertyToolRow = AnnotationTool & PropertyToolDraftItem;

const props = defineProps<{
  open: boolean;
  property: LabelAttribute | undefined;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();
const { t } = useI18n();
const toolStore = useLabelToolStore();
const draft = ref<PropertyToolDraftItem[]>([]);

// 工具定义与草稿按 value 合并，模板无需执行查找或类型兼容逻辑。
const toolRows = computed<PropertyToolRow[]>(() =>
  toolStore.tools.map((tool) => ({
    ...tool,
    ...(draft.value.find((item) => item.toolValue === tool.value) ?? {
      toolValue: tool.value,
      checked: false,
    }),
  })),
);

/** 根据当前属性重新创建完整工具草稿，避免不同属性共享临时状态。 */
watch(
  () => [props.open, props.property?.id] as const,
  ([open, propertyId]) => {
    if (!open || propertyId === undefined) return;
    draft.value = createPropertyToolDraft(
      toolStore.tools,
      toolStore.getPropertyAssociations(propertyId),
    );
  },
  { immediate: true },
);

/** 更新工具勾选状态；取消勾选时由草稿函数同步清除工具属性。 */
function handleToolChecked(toolValue: string): void {
  draft.value = draft.value.map((item) =>
    item.toolValue === toolValue
      ? {
          ...item,
          checked: !item.checked,
          toolPropertyCode: !item.checked ? item.toolPropertyCode : undefined,
        }
      : item,
  );
}

/** 接收 Select 的宽泛值，并仅保留有效字符串工具属性编码。 */
function handleToolPropertyChange(toolValue: string, value: unknown): void {
  draft.value = updatePropertyToolCode(
    draft.value,
    toolValue,
    typeof value === "string" ? value : undefined,
  );
}

/** 关闭弹窗并丢弃尚未写入 store 的本地草稿。 */
function handleCancel(): void {
  emit("update:open", false);
}

/** 过滤不完整关联后整体保存当前标签属性的工具配置。 */
function handleSubmit(): void {
  if (props.property) {
    toolStore.setPropertyAssociations(
      props.property.id,
      normalizePropertyToolAssociations(toolStore.tools, draft.value),
    );
  }
  emit("update:open", false);
}

/** 将工具标识转换为现有国际化定义使用的驼峰键。 */
function getToolTextKey(
  toolValue: string,
  field: "name" | "description",
): string {
  const key =
    toolValue === "lung_segmentation" ? "lungSegmentation" : toolValue;
  return `labelManagement.tools.definitions.${key}.${field}`;
}

// 工具属性编码与语言包键集中维护，避免模板内嵌套条件转换。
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

/** 返回工具属性的国际化键，未知编码保留原值以支持后续定义。 */
function getToolPropertyTextKey(code: string): string {
  return `labelManagement.tools.properties.${toolPropertyTextKeys[code] ?? code}`;
}
</script>

<template>
  <a-modal
    :open="open"
    :width="780"
    :ok-text="t('labelManagement.tools.actions.submit')"
    :cancel-text="t('labelManagement.tools.actions.cancel')"
    class="label-property-tool-association-modal"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <template #title>
      <div class="lptam-heading flex items-center gap-16">
        <span class="lptam-icon flex-center"><LinkOutlined /></span>
        <div class="lptam-title">
          <div class="font-xl">{{ t("labelManagement.tools.title") }}</div>
          <p class="lptam-description font-sm">
            {{
              t("labelManagement.tools.description", {
                name: property?.attributeName,
              })
            }}
          </p>
        </div>
      </div>
    </template>

    <div class="lptam-section-heading flex-between font-sm">
      <span>{{ t("labelManagement.tools.sections.definitions") }}</span>
      <span>{{
        t("labelManagement.tools.total", { count: toolRows.length })
      }}</span>
    </div>

    <div class="lptam-tools">
      <article
        v-for="tool in toolRows"
        :key="tool.value"
        class="lptam-tool-row"
        :class="tool.checked ? 'checked' : ''"
      >
        <a-checkbox
          :checked="tool.checked"
          @change="handleToolChecked(tool.toolValue)"
        />
        <div
          class="lptam-tool-info pointer"
          @click="handleToolChecked(tool.toolValue)"
        >
          <strong class="font-base">{{
            t(getToolTextKey(tool.value, "name"))
          }}</strong>
          <span class="font-xs">{{
            t(getToolTextKey(tool.value, "description"))
          }}</span>
        </div>
        <a-select
          class="lptam-tool-select"
          :data-tool-value="tool.value"
          :value="tool.toolPropertyCode"
          :disabled="!tool.checked || tool.properties.length === 0"
          :placeholder="t('labelManagement.tools.propertyPlaceholder')"
          @change="handleToolPropertyChange(tool.value, $event)"
        >
          <a-select-option
            v-for="toolProperty in tool.properties"
            :key="toolProperty.code"
            :value="toolProperty.code"
          >
            {{ t(getToolPropertyTextKey(toolProperty.code)) }}
          </a-select-option>
        </a-select>
      </article>
    </div>
  </a-modal>
</template>

<style scoped lang="less">
.label-property-tool-association-modal {
  .lptam-heading {
    padding-bottom: 20px;
    border-bottom: 1px solid var(--dm-border-2);
  }

  .lptam-icon {
    flex: 0 0 42px;
    height: 42px;
    border-radius: 8px;
    color: var(--dm-primary);
    background: var(--dm-primary-bg);
  }

  .lptam-description {
    margin: 0;
    color: var(--dm-text-3);
  }

  .lptam-section-heading {
    padding: 8px 0;
    color: var(--dm-text-3);
  }

  .lptam-tools {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: max(480px, 80vh);
    overflow-y: auto;
  }

  .lptam-tool-row {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) minmax(240px, 340px);
    gap: 16px;
    align-items: center;
    min-height: 78px;
    padding: 14px 16px;
    border: 1px solid var(--dm-border-2);
    border-radius: 8px;
    background: var(--dm-bg-container);
    &.checked {
      border-color: var(--dm-primary-border);
    }
  }

  .lptam-tool-info {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;

    span {
      overflow: hidden;
      color: var(--dm-text-3);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .lptam-tool-select {
    width: 100%;
  }
}
</style>
