<script setup lang="ts">
import { computed } from "vue";
import { Select } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";
import { useI18n } from "vue-i18n";
import type {
  TemplateLabel,
  TemplateMapping,
  TemplateModelLabel,
} from "@/types/label-template";

// 关系归父页统一草稿管理，本组件只发送新集合，不修改 props。
// 模型候选来源和失败重试由父页负责，保持与 API 协议隔离。
// 父页传入自定义与全局标签；开启匹配后的完整性由统一保存校验负责。
const props = defineProps<{
  labels: TemplateLabel[];
  mappings: TemplateMapping[];
  candidates: TemplateModelLabel[];
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:mappings": [value: TemplateMapping[]] }>();
const { t } = useI18n();

// 候选占用仅限当前模板；改名、删标签和解除映射后立即重算提示与禁选状态。
// 当前行自己的选择不算占用，确保已保存关系可以正常回显和改选。
// 删除标签后可能先收到 labels 更新，失效标签的关系不继续锁定候选。
const rows = computed(() => {
  const names = new Map(props.labels.map((label) => [label.id, label.name]));
  return props.labels.map((label) => {
    const options = props.candidates.map((candidate) => {
      const displayName = candidate.modelName
        ? `${candidate.modelName} / ${candidate.name}`
        : candidate.name;
      const owner = props.mappings.find(
        (mapping) =>
          mapping.modelLabelId === candidate.id &&
          mapping.labelId !== label.id &&
          names.has(mapping.labelId),
      );
      return {
        value: candidate.id,
        label: owner
          ? t("labelTemplate.editor.matching.occupied", {
              name: displayName,
              label: names.get(owner.labelId),
            })
          : displayName,
        disabled: Boolean(owner),
      };
    });
    const mapping = props.mappings.find((item) => item.labelId === label.id);
    // 已失效候选仅在原行按保存快照回显，不能作为其他行的新候选。
    if (mapping && !options.some((item) => item.value === mapping.modelLabelId))
      options.push({
        value: mapping.modelLabelId,
        label: mapping.modelLabelName || mapping.modelLabelId,
        disabled: true,
      });
    return {
      id: label.id,
      name: label.name,
      value: mapping?.modelLabelId,
      options,
      accessibleName: t("labelTemplate.editor.matching.selectForLabel", {
        name: label.name,
      }),
      // 每行绑定所属标签，模板只负责选择事件透传。
      handleChange: (value: SelectValue) => handleChange(label.id, value),
    };
  });
});

/**
 * 只替换当前行；清除时移除该关系，未选择的标签不会生成空映射。
 * 非字符串是 Select 清空时的空值，不把控件协议写入业务映射。
 * 编辑过程允许暂时清空，保存时必须全部匹配；正式合法性仍由后端校验。
 */
function handleChange(labelId: string, value: SelectValue) {
  if (props.disabled) return;
  const selected = typeof value === "string" ? value : undefined;
  // 同时检查候选与占用，避免事件到达时旧下拉仍允许已被其他行占用的项。
  if (
    selected &&
    (!props.candidates.some((candidate) => candidate.id === selected) ||
      props.mappings.some(
        (mapping) =>
          mapping.labelId !== labelId &&
          mapping.modelLabelId === selected &&
          props.labels.some((label) => label.id === mapping.labelId),
      ))
  ) {
    return;
  }
  const mappings = props.mappings.filter(
    (mapping) => mapping.labelId !== labelId,
  );
  // 快照随当前候选同步更新，改选后不能沿用旧模型名称。
  if (selected)
    mappings.push({
      labelId,
      modelLabelId: selected,
      modelLabelName: props.candidates.find(
        (candidate) => candidate.id === selected,
      )!.name,
    });
  emit("update:mappings", mappings);
}
</script>

<template>
  <div class="model-mapping-editor flex-column gap-12">
    <!-- 每行保留完整标签名，长名称换行，模型搜索由 Select 按候选文案过滤。 -->
    <div v-for="row in rows" :key="row.id" class="mme-row pd-12 gap-12">
      <div class="mme-label flex-column gap-12">
        <span class="mme-caption">
          {{ t("labelTemplate.editor.matching.currentLabel") }}
        </span>
        <span class="font-bold">{{ row.name }}</span>
      </div>
      <span class="mme-arrow" aria-hidden="true">→</span>
      <div class="mme-target flex-column gap-12">
        <span class="mme-caption">
          {{ t("labelTemplate.editor.matching.modelLabel") }}
        </span>
        <Select
          show-search
          allow-clear
          option-filter-prop="label"
          :value="row.value"
          :options="row.options"
          :disabled="disabled"
          :aria-label="row.accessibleName"
          :placeholder="t('labelTemplate.editor.matching.placeholder')"
          @change="row.handleChange"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.mme-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  background: var(--dm-bg-layout);
}
.mme-label,
.mme-target {
  min-width: 0;
  overflow-wrap: anywhere;
}
.mme-caption {
  color: var(--dm-text-3);
}
.mme-arrow {
  align-self: end;
  line-height: 32px;
  color: var(--dm-primary);
}
</style>
