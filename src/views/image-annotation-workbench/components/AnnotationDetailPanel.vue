<script setup lang="ts">
import { ref, watch } from "vue";
import { CloseOutlined } from "@ant-design/icons-vue";

import type { ImageAnnotationResult } from "../types";

const props = defineProps<{
  result: ImageAnnotationResult;
  labelOptions: string[];
  isGlobalTag?: boolean;
  showQualityCommentAction?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  qualityComment: [];
  update: [patch: Partial<ImageAnnotationResult>];
}>();

const customRadioOptions = ["选项1", "选项2", "选项3"];
const customCheckboxOptions = ["选项1", "选项2", "选项3"];
const label = ref(props.result.label);
const customText1 = ref(props.result.customText1 ?? "");
const customText2 = ref(props.result.customText2 ?? "");
const customRadio = ref(props.result.customRadio ?? "选项1");
const customCheckboxes = ref<string[]>(props.result.customCheckboxes ?? []);
const labelName = ref(
  props.result.labelName ?? `${props.result.label}${props.result.order}`,
);

/** 选中列表切换对象时，用新的对象属性重置详情表单。 */
watch(
  () => props.result.id,
  () => {
    label.value = props.result.label;
    customText1.value = props.result.customText1 ?? "";
    customText2.value = props.result.customText2 ?? "";
    customRadio.value = props.result.customRadio ?? "选项1";
    customCheckboxes.value = [...(props.result.customCheckboxes ?? [])];
    labelName.value =
      props.result.labelName ?? `${props.result.label}${props.result.order}`;
  },
);

/** 标签类型切换会同步更新当前标注对象的标签分组。 */
function handleLabelChange(value: string): void {
  if (props.isGlobalTag) return;
  label.value = value;
  emit("update", { label: value });
}
/** 修改当前对象的展示名称，不改变标签类型分组。 */
function handleLabelNameChange(value: string): void {
  if (props.isGlobalTag) return;
  labelName.value = value;
  emit("update", { labelName: value });
}
/** 统一处理输入框原生 change 事件，避免在模板中写类型断言。 */
function getInputValue(event: Event): string {
  return (event.target as HTMLInputElement).value;
}
/** 统一读取复选框状态，供模板事件调用。 */
function getCheckedValue(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}
/** 更新文本属性，保留空值以支持用户主动清空字段。 */
function handleTextChange(
  field: "customText1" | "customText2",
  value: string,
): void {
  emit("update", { [field]: value });
}
/** 更新单选属性。 */
function handleRadioChange(value: string): void {
  customRadio.value = value;
  emit("update", { customRadio: value });
}
/** 更新多选属性并回传新数组，避免直接暴露组件内部引用。 */
function handleCheckboxChange(option: string, checked: boolean): void {
  const nextValues = checked
    ? [...customCheckboxes.value, option]
    : customCheckboxes.value.filter((item) => item !== option);
  customCheckboxes.value = nextValues;
  emit("update", { customCheckboxes: nextValues });
}
</script>

<template>
  <section class="annotation-detail-panel" aria-label="对象属性">
    <header class="adp-header">
      <strong>对象属性</strong>
      <button
        type="button"
        class="adp-close-button"
        aria-label="关闭对象属性"
        title="关闭"
        @click="emit('close')"
      >
        <CloseOutlined />
      </button>
    </header>
    <div class="adp-form">
      <label class="adp-field"
        ><span>标签</span
        ><a-select
          :value="props.isGlobalTag ? '全局标签' : label"
          :disabled="props.isGlobalTag"
          @change="handleLabelChange"
          ><a-select-option
            v-for="option in labelOptions"
            :key="option"
            :value="option"
            >{{ option }}</a-select-option
          ></a-select
        ></label
      >
      <label class="adp-field"
        ><span>对象名称</span
        ><a-input
          :value="labelName"
          :disabled="props.isGlobalTag"
          @change="handleLabelNameChange(getInputValue($event))"
      /></label>
      <label class="adp-field"
        ><span>自定义属性1</span
        ><a-input
          :value="customText1"
          @change="handleTextChange('customText1', getInputValue($event))"
      /></label>
      <label class="adp-field"
        ><span>自定义属性2</span
        ><a-input
          :value="customText2"
          @change="handleTextChange('customText2', getInputValue($event))"
      /></label>
      <fieldset class="adp-fieldset">
        <legend>自定义属性3</legend>
        <label
          v-for="option in customRadioOptions"
          :key="option"
          class="adp-option"
          ><input
            type="radio"
            name="custom-radio"
            :checked="customRadio === option"
            @change="handleRadioChange(option)"
          />{{ option }}</label
        >
      </fieldset>
      <fieldset class="adp-fieldset">
        <legend>自定义属性4</legend>
        <label
          v-for="option in customCheckboxOptions"
          :key="option"
          class="adp-option"
          ><input
            type="checkbox"
            :checked="customCheckboxes.includes(option)"
            @change="handleCheckboxChange(option, getCheckedValue($event))"
          />{{ option }}</label
        >
      </fieldset>
    </div>
    <footer
      v-if="showQualityCommentAction && !props.isGlobalTag"
      class="adp-footer"
    >
      <button
        type="button"
        class="adp-quality-comment-button"
        @click="emit('qualityComment')"
      >
        质检批注
      </button>
    </footer>
  </section>
</template>

<style scoped lang="less">
.annotation-detail-panel {
  box-sizing: border-box;
  display: flex;
  width: 330px;
  height: 100%;
  flex: 0 0 330px;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #111c2c;
  color: #dbe8f6;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.adp-header {
  display: flex;
  height: 55px;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
  border-bottom: 1px solid #20314a;
}
.adp-header strong {
  font-size: 16px;
}
.adp-close-button {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 0;
  background: transparent;
  color: #8297b0;
  cursor: pointer;
  font-size: 18px;
}
.adp-close-button:hover {
  color: #dbe9f8;
}
.adp-form {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}
.adp-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 16px;
  color: #a8b9ce;
  font-size: 12px;
}
.adp-field :deep(.ant-input),
.adp-field :deep(.ant-select-selector) {
  border-color: #344861 !important;
  background: #0d1726 !important;
  color: #e2edf8 !important;
}
.adp-field :deep(.ant-input) {
  height: 34px;
}
.adp-fieldset {
  margin: 0 0 16px;
  padding: 0;
  border: 0;
  color: #a8b9ce;
  font-size: 12px;
}
.adp-fieldset legend {
  margin-bottom: 8px;
}
.adp-option {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0 14px 8px 0;
  color: #d1deed;
}
.adp-option input {
  accent-color: #00c9aa;
}
.adp-footer {
  padding: 14px 16px;
  border-top: 1px solid #20314a;
  background: #111c2c;
}
.adp-quality-comment-button {
  width: 100%;
  height: 34px;
  border: 1px solid #00a98d;
  border-radius: 4px;
  background: #007f6e;
  color: #e8fffb;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
}
.adp-quality-comment-button:hover {
  background: #009b84;
}
</style>
