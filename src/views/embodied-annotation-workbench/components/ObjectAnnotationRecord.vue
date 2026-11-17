<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { DeleteOutlined } from "@ant-design/icons-vue";
import type {
  AttributeValue,
  QualityIssue,
  TargetKeyframe,
  TargetObject,
  WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/types";
import TemplateAttributes from "./TemplateAttributes.vue";

const props = defineProps<{
  target: TargetObject;
  keyframe?: TargetKeyframe;
  targets: TargetObject[];
  template: WorkbenchTemplate | null;
  locked: boolean;
  issues: QualityIssue[];
  showValidation: boolean;
}>();
const emit = defineEmits<{
  target: [patch: Partial<TargetObject>, id: string];
  category: [labelId: string, id: string];
  attribute: [
    scope: "target",
    labelId: string,
    attributeId: string,
    value: AttributeValue,
    id: string,
  ];
  invalidDraft: [id: string, invalid: boolean];
  associate: [sourceId: string, frame: number, destinationId: string];
  remove: [id: string, frame?: number];
  select: [id: string];
  seek: [ms: number];
}>();
const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.inspector";
const labels = computed(
  () =>
    props.template?.labels.filter(
      (label) =>
        label.tool === "rectangle" &&
        (props.template?.editorKind !== "embodied" || label.scope === "object"),
    ) ?? [],
);
const label = computed(() =>
  labels.value.find((item) => item.id === props.target.labelId),
);
const categoryOptions = computed(() =>
  labels.value.map((item) => ({ value: item.id, label: item.displayName })),
);
const scopedIssues = computed(() =>
  props.issues.filter(
    (issue) => !issue.resolved && issue.targetId === props.target.id,
  ),
);
const frameCaption = computed(() =>
  props.keyframe
    ? t(`${prefix}.frame`, { frame: props.keyframe.frame })
    : t(`${prefix}.noFrames`),
);
// 已明确关联的身份即使不再列为候选，也用名称与Track回显，不能显示内部UUID。
const associationValue = computed(() =>
  props.keyframe?.associated
    ? {
        value: props.target.id,
        label: `${props.target.name} · ${props.target.trackId}`,
      }
    : undefined,
);
const associationOptions = computed(() =>
  props.targets
    .filter(
      (target) =>
        // 标签名称可以重复或改名，关联只能使用相同的稳定标签ID。
        Boolean(props.target.labelId) &&
        target.labelId === props.target.labelId &&
        target.id !== props.target.id,
    )
    .map((target) => ({
      value: target.id,
      label: `${target.name} · ${target.trackId}`,
      // 同一已有身份同帧已绘制时禁止覆盖，不能静默替换已有坐标。
      disabled:
        target.id !== props.target.id &&
        props.keyframe !== undefined &&
        target.keyframes.some((frame) => frame.frame === props.keyframe!.frame),
    })),
);
/** 每条记录显式传对象ID，不能因焦点或前一条选择错改其他对象。 */
function handleName(value: string): void {
  if (!props.locked) emit("target", { name: value }, props.target.id);
}
/** 标签由项目模板定义，父层继续确认共享属性变更。 */
function handleCategory(value: unknown): void {
  if (
    !props.locked &&
    typeof value === "string" &&
    categoryOptions.value.some((item) => item.value === value)
  )
    emit("category", value, props.target.id);
}
/** 关联只携带本次绘框的源帧，不触发全局对象合并。 */
function handleAssociate(value: unknown): void {
  const selected =
    typeof value === "object" && value !== null && "value" in value
      ? value.value
      : value;
  if (
    !props.locked &&
    props.keyframe &&
    typeof selected === "string" &&
    selected !== props.target.id &&
    associationOptions.value.some(
      (option) => option.value === selected && !option.disabled,
    )
  )
    emit("associate", props.target.id, props.keyframe.frame, selected);
}
/** 定位到记录的固定绘制时间，不修改记录帧号。 */
function handleSeek(): void {
  emit("select", props.target.id);
  if (props.keyframe) emit("seek", props.keyframe.timeMs);
}
/** 删除本条记录；没有绘框的旧引用交由父层解除关联。 */
function handleRemove(): void {
  if (!props.locked) emit("remove", props.target.id, props.keyframe?.frame);
}
/** 模板属性按对象ID保存，多帧的同一实体复用属性答案。 */
function handleAttribute(attributeId: string, value: AttributeValue): void {
  if (!props.locked && label.value)
    emit(
      "attribute",
      "target",
      label.value.id,
      attributeId,
      value,
      props.target.id,
    );
}
/** JSON 草稿始终绑定对象，不因多个记录共享对象而串到其他身份。 */
function handleInvalidDraft(attributeId: string, invalid: boolean): void {
  emit(
    "invalidDraft",
    `target:${props.target.id}:${props.target.labelId}:${attributeId}`,
    invalid,
  );
}
</script>

<template>
  <section
    class="object-annotation-record wi-object m-b-12 pd-12"
    :data-target-id="target.id"
    :data-record-frame="keyframe?.frame"
  >
    <a-tooltip :title="t(`${prefix}.deleteRecord`)">
      <a-button
        class="oar-delete"
        type="text"
        danger
        :disabled="locked"
        :aria-label="t(`${prefix}.deleteRecord`)"
        @click="handleRemove"
        ><template #icon><DeleteOutlined /></template
      ></a-button>
    </a-tooltip>

    <a-form layout="vertical" class="oar-form oar-row">
      <a-form-item
        :label="t(`${prefix}.targetName`)"
        required
        data-field="name"
      >
        <a-input
          :value="target.name"
          :disabled="locked"
          :aria-label="t(`${prefix}.targetName`)"
          @update:value="handleName"
        />
      </a-form-item>
      <a-form-item
        :label="t(`${prefix}.category`)"
        required
        data-field="labelId"
      >
        <a-select
          :value="target.labelId"
          :options="categoryOptions"
          :disabled="locked || !template"
          :aria-label="t(`${prefix}.category`)"
          @change="handleCategory"
        />
      </a-form-item>
      <a-form-item :label="t(`${prefix}.recordFrame`)">
        <div class="oar-frame items-center gap-4">
          <a-button type="link" class="pd-0" @click="handleSeek">{{
            frameCaption
          }}</a-button>
        </div>
      </a-form-item>
      <a-form-item :label="t(`${prefix}.associateObject`)">
        <a-select
          :value="associationValue"
          label-in-value
          :options="associationOptions"
          :disabled="locked || !keyframe || !label"
          :placeholder="t(`${prefix}.selectAssociation`)"
          :aria-label="t(`${prefix}.associateObject`)"
          @change="handleAssociate"
        />
      </a-form-item>
    </a-form>
    <a-form layout="vertical" class="oar-form">
      <TemplateAttributes
        v-if="label"
        :key="target.id + ':' + label.id"
        :label="label"
        :values="target.attributes"
        :locked="locked"
        :issues="scopedIssues"
        :show-validation="showValidation"
        @update="handleAttribute"
        @invalid-draft="handleInvalidDraft"
      />
    </a-form>
  </section>
</template>

<style scoped>
.object-annotation-record {
  position: relative;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
/* 四项字段依次独占一行，右上角保留独立删除命中区。 */
.oar-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
}
.oar-form {
  /* 基础信息与模板属性共同避让删除图标，保证两组控件右边缘一致。 */
  padding-right: 28px;
}
.oar-row :deep(.ant-form-item) {
  min-width: 0;
}
.oar-row :deep(.ant-form-item-label) {
  white-space: nowrap;
}
.oar-frame {
  white-space: nowrap;
}
.oar-delete.ant-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.oar-form :deep(.ant-form-item) {
  margin-bottom: 12px;
}
.oar-form :deep(.ant-form-item-label) {
  padding-bottom: 6px;
}
.oar-form :deep(.ant-form-item-label > label) {
  font-weight: 600;
}
.oar-form :deep(.ant-select) {
  width: 100%;
}
</style>
