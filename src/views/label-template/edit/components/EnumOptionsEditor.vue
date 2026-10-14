<script setup lang="ts">
import { computed } from "vue";
import { Button, Checkbox, Empty, Input, Radio } from "ant-design-vue";
import { enumDefaultIds } from "../editor-model";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import type {
  TemplateProperty,
  TemplateEnumOption,
} from "@/types/label-template";

const props = defineProps<{ property: TemplateProperty; disabled?: boolean }>();
const emit = defineEmits<{ change: [property: TemplateProperty] }>();
const { t } = useI18n();
/** 跟随父草稿的选择派生复选状态，不在子组件另存一份默认项。 */
const selectedIds = computed(() => enumDefaultIds(props.property));

/**
 * 仅更新指定项并返回新对象，避免直接写入父组件嵌套草稿。
 * 名称、值和说明独立修改；默认项使用 ID，改值不会丢失关联。
 * 枚举项是否完整由父级保存校验，不在输入中途过滤空项。
 */
function handleField(
  id: string,
  field: "name" | "value" | "description",
  value: string,
) {
  if (props.disabled) return;
  const options = (props.property.options ?? []).map((option) =>
    option.id === id ? { ...option, [field]: value } : option,
  );
  emit("change", { ...props.property, options });
}

/**
 * 新增稳定的本地选项 ID，默认项不会因名称或值修改而漂移。
 * 新行留空等待用户填写，不添加尚未确认的唯一性或格式约束。
 * 只发出组件变更事件，模板始终由父编辑器统一手动保存。
 */
function handleAdd() {
  if (props.disabled) return;
  const option: TemplateEnumOption = {
    id: crypto.randomUUID(),
    name: "",
    value: "",
    description: "",
  };
  emit("change", {
    ...props.property,
    options: [...(props.property.options ?? []), option],
  });
}

/**
 * 删除项只移除其默认选择；多选的其他默认项继续保留。
 * 删除最后一项保留空列表，允许用户继续编辑或切换属性类型。
 * 不自动选择剩余项，避免保存用户没有指定的默认行为。
 */
function handleRemove(id: string) {
  if (props.disabled) return;
  const remaining = selectedIds.value.filter((selected) => selected !== id);
  emit("change", {
    ...props.property,
    options: (props.property.options ?? []).filter(
      (option) => option.id !== id,
    ),
    defaultValue:
      props.property.multiple && remaining.length
        ? remaining
        : (remaining[0] ?? null),
  });
}

/**
 * 单选替换 ID，多选逐项增删 ID，取消最后一项后恢复无默认值。
 * 无选择仍用 null，避免把空数组误当成已设置默认项。
 * 保存请求中禁止改动，与父编辑器的统一禁用状态一致。
 */
function handleDefault(id: string) {
  if (props.disabled) return;
  let defaultValue: TemplateProperty["defaultValue"] = id;
  if (props.property.multiple) {
    const selected = selectedIds.value.includes(id)
      ? selectedIds.value.filter((selected) => selected !== id)
      : [...selectedIds.value, id];
    defaultValue = selected.length ? selected : null;
  }
  emit("change", { ...props.property, defaultValue });
}
</script>

<template>
  <div class="enum-options-editor">
    <div class="items-center m-b-12">
      <Button size="small" :disabled="disabled" @click="handleAdd">
        <template #icon><PlusOutlined /></template>
        {{ t("labelTemplate.editor.property.enum.add") }}
      </Button>
    </div>
    <!-- 窄窗口允许横向滚动，避免枚举名称/值/说明被压缩到无法编辑。 -->
    <div class="eoe-table">
      <div
        v-if="property.options?.length"
        class="eoe-row eoe-heading font-xs gap-12 m-b-8"
      >
        <span>{{ t("labelTemplate.editor.property.enum.name") }}</span>
        <span>{{ t("labelTemplate.editor.property.enum.value") }}</span>
        <span>{{ t("labelTemplate.editor.property.enum.description") }}</span>
        <span>{{ t("labelTemplate.editor.property.enum.default") }}</span>
        <span />
      </div>
      <div
        v-for="option in property.options"
        :key="option.id"
        class="eoe-row gap-12 m-b-8"
      >
        <Input
          :value="option.name"
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.enum.name')"
          :placeholder="t('labelTemplate.editor.property.enum.name')"
          @update:value="handleField(option.id, 'name', $event)"
        />
        <Input
          :value="option.value"
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.enum.value')"
          :placeholder="t('labelTemplate.editor.property.enum.value')"
          @update:value="handleField(option.id, 'value', $event)"
        />
        <Input
          :value="option.description"
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.enum.description')"
          :placeholder="t('labelTemplate.editor.property.enum.description')"
          @update:value="handleField(option.id, 'description', $event)"
        />
        <Checkbox
          v-if="property.multiple"
          :checked="selectedIds.includes(option.id)"
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.enum.default')"
          @change="handleDefault(option.id)"
          >{{ t("labelTemplate.editor.property.enum.defaultLabel") }}</Checkbox
        >
        <Radio
          v-else
          :checked="property.defaultValue === option.id"
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.enum.default')"
          @change="handleDefault(option.id)"
          >{{ t("labelTemplate.editor.property.enum.defaultLabel") }}</Radio
        >
        <Button
          type="text"
          danger
          :disabled="disabled"
          :aria-label="t('labelTemplate.editor.property.enum.remove')"
          :title="t('labelTemplate.editor.property.enum.remove')"
          @click="handleRemove(option.id)"
          ><template #icon><DeleteOutlined /></template
        ></Button>
      </div>
    </div>
    <Empty
      v-if="!property.options?.length"
      :image="Empty.PRESENTED_IMAGE_SIMPLE"
      :description="t('labelTemplate.editor.property.enum.empty')"
    />
  </div>
</template>

<style scoped>
.eoe-table {
  overflow-x: auto;
}
.eoe-row {
  display: grid;
  /* 枚举名称、值和说明按原型保持约 360px，右侧保留默认项与删除操作。 */
  grid-template-columns: repeat(3, minmax(240px, 360px)) 80px 32px;
  align-items: center;
}
.eoe-heading {
  color: var(--dm-text-2);
}
</style>
