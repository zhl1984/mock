<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import dayjs, { type Dayjs } from "dayjs";
import { useSceneTypeStore } from "@/stores/scene-type";
import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";

const props = defineProps<{
  /**
   * 表单模式：create 为新建（全部可编辑，起止时间为范围选择器）；
   * edit 为详情编辑（名称/场景类型/项目类型禁用回显，起止时间受锁定规则约束）。
   */
  mode?: "create" | "edit";
}>();

const { t } = useI18n();
const sceneTypeStore = useSceneTypeStore();

// 表单状态经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
const projectName = defineModel<string>("projectName", { default: "" });
// 场景类型表单值为后端编码（code），默认为空；候选加载完成后按编码回显名称。
const sceneType = defineModel<string | undefined>("sceneCode");
// 项目类型（标注设计器）id；接口为单值，本页使用组件的单选模式。
const annotationTypeId = defineModel<number | undefined>("annotationTypeId");
const dateRange = defineModel<[string, string] | undefined>("dateRange");
const description = defineModel<string>("description", { default: "" });

// 编辑模式标记与起止时间拆分值：编辑态渲染为开始/结束两个独立日期选择器。
const isEdit = computed(() => props.mode === "edit");
const startDate = computed(() => dateRange.value?.[0]);
const endDate = computed(() => dateRange.value?.[1]);
// 今日零点的日期文本：编辑锁定规则按自然日比较，YYYY-MM-DD 字符串可直接比较先后。
const todayText = dayjs().format("YYYY-MM-DD");
// 开始/结束时间等于或早于本日时锁定不可更改（项目已开始/已到期的时间不可调整）。
const startLocked = computed(
  () => (dateRange.value?.[0] ?? todayText) <= todayText,
);
const endLocked = computed(
  () => (dateRange.value?.[1] ?? todayText) <= todayText,
);

// 场景类型候选加载失败标记：仅控制本模块内的错误提示与重试入口。
const sceneTypeError = ref(false);
let disposed = false;

// 场景类型下拉候选：编码为值、名称为文案，经全局缓存 store 一次加载。
const sceneTypeOptions = computed(() =>
  sceneTypeStore.data.map((item) => ({ value: item.code, label: item.name })),
);

// 场景类型候选加载中状态，直接映射全局 store 的加载阶段。
const isLoading = computed(() => sceneTypeStore.status === "loading");

/** 选择场景类型；非字符串值（如清空）收敛为 undefined，交由必填校验兜底。 */
function handleSceneTypeChange(value: unknown): void {
  sceneType.value = typeof value === "string" ? value : undefined;
}

/** 编辑模式开始日期禁选规则：本日及更早、晚于当前截止日期的日期均不可选。 */
function disableStartDate(current: Dayjs): boolean {
  const currentText = current.format("YYYY-MM-DD");
  // 可编辑的排期只能调整到未来；晚于截止会立即违反起止顺序约束。
  return (
    currentText <= todayText ||
    (endDate.value !== undefined && currentText > endDate.value)
  );
}

/** 编辑模式结束日期禁选规则：本日及更早、早于当前开始日期的日期均不可选。 */
function disableEndDate(current: Dayjs): boolean {
  const currentText = current.format("YYYY-MM-DD");
  return (
    currentText <= todayText ||
    (startDate.value !== undefined && currentText < startDate.value)
  );
}

/** 编辑模式更新开始日期：写回元组保持草稿结构；非字符串值忽略（不允许清空）。 */
function handleStartDateChange(value: unknown): void {
  if (typeof value !== "string" || !value) return;
  dateRange.value = [value, dateRange.value?.[1] ?? value];
}

/** 编辑模式更新结束日期：写回元组保持草稿结构；非字符串值忽略（不允许清空）。 */
function handleEndDateChange(value: unknown): void {
  if (typeof value !== "string" || !value) return;
  dateRange.value = [dateRange.value?.[0] ?? value, value];
}

/** 等待场景类型 Store 初始化；失败时在本模块展示提示，支持手动重试。 */
async function loadSceneTypes(): Promise<void> {
  sceneTypeError.value = false;
  try {
    await sceneTypeStore.initialize();
  } catch {
    // 组件已卸载时不再回写状态，避免过期提示。
    if (!disposed) sceneTypeError.value = true;
  }
}

// 首次进入页面时加载场景类型候选；store 内含缓存与并发请求合并，成功后不再调用接口。
onMounted(() => {
  void loadSceneTypes();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <!-- 容器不再嵌套 a-form：表单项由页面级 a-form 提供校验上下文（layout 与行内错误提示）。 -->
  <div class="basic-config-section">
    <!-- 场景类型候选加载失败时不阻断表单其他字段，提供重试入口。 -->
    <a-alert
      v-if="sceneTypeError"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.sceneTypeLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadSceneTypes">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <div class="bcs-row">
      <a-form-item
        :label="t('projectManagement.create.fields.name')"
        name="projectName"
        required
      >
        <!-- 编辑模式：名称创建后不可修改，禁用回显。 -->
        <a-input
          v-model:value="projectName"
          size="middle"
          :disabled="isEdit"
          :placeholder="t('projectManagement.create.placeholders.name')"
        />
      </a-form-item>
      <!-- 场景类型为必填项；必填校验在页面提交流程统一执行。编辑模式禁用回显。 -->
      <a-form-item
        :label="t('projectManagement.create.fields.sceneType')"
        name="sceneType"
        required
      >
        <a-select
          :value="sceneType"
          size="middle"
          :options="sceneTypeOptions"
          :loading="isLoading"
          :disabled="isEdit"
          :placeholder="t('projectManagement.create.placeholders.sceneType')"
          @update:value="handleSceneTypeChange"
        />
      </a-form-item>
    </div>
    <!-- 项目类型为必填项（接口 annotationTypeId）；本页使用组件单选模式，点选卡片即输出 id。
         编辑模式禁用点选，仅回显选中卡片。 -->
    <a-form-item
      class="secondary-form-field--double"
      :label="t('projectManagement.create.fields.projectType')"
      name="annotationTypeId"
      required
    >
      <DmProjectTypeSelector v-model="annotationTypeId" :disabled="isEdit" />
    </a-form-item>
    <!-- 起止时间为必填项（标签必填标记）；必填与顺序校验由页面行内规则执行。 -->
    <a-form-item
      :label="t('projectManagement.create.fields.dateRange')"
      name="dateRange"
      required
    >
      <!-- 创建模式：范围选择器整行占满。 -->
      <a-range-picker
        v-if="!isEdit"
        v-model:value="dateRange"
        size="middle"
        class="bcs-date-range"
        value-format="YYYY-MM-DD"
      />
      <!-- 编辑模式：开始/结束独立选择，各自按锁定与禁选规则约束（见需求文档编辑模式章节）。 -->
      <div v-else class="bcs-date-edit">
        <a-date-picker
          :value="startDate"
          size="middle"
          :disabled="startLocked"
          :disabled-date="disableStartDate"
          :allow-clear="false"
          value-format="YYYY-MM-DD"
          @update:value="handleStartDateChange"
        />
        <a-date-picker
          :value="endDate"
          size="middle"
          :disabled="endLocked"
          :disabled-date="disableEndDate"
          :allow-clear="false"
          value-format="YYYY-MM-DD"
          @update:value="handleEndDateChange"
        />
      </div>
    </a-form-item>
    <a-form-item :label="t('projectManagement.create.fields.description')">
      <a-textarea
        v-model:value="description"
        size="middle"
        :rows="1"
        :placeholder="t('projectManagement.create.placeholders.description')"
      />
    </a-form-item>
  </div>
</template>

<style scoped>
/* 基础配置表单：项目名称与场景类型同排两列，其余字段整行展示。 */
.bcs-row {
  display: grid;
  width: min(816px, 100%);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

.basic-config-section :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}

.basic-config-section :deep(.ant-form-item.secondary-form-field--double) {
  width: 816px;
  max-width: 100%;
}

.basic-config-section :deep(.ant-form-item-control-input-content > *) {
  width: 100%;
}

/* 起止时间选择器占满整行，与文本框宽度一致。 */
.bcs-date-range {
  width: 100%;
}

/* 编辑模式起止时间：开始/结束两个独立选择器并排两列，与上方双列栅格对齐。 */
.bcs-date-edit {
  display: grid;
  width: min(816px, 100%);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

/* 窄屏时编辑模式两个日期选择器退化为单列。 */
@media (width <= 640px) {
  .bcs-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .bcs-date-edit {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
