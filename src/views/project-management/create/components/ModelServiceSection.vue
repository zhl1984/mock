<script setup lang="ts">
import { computed } from "vue";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();

// SALT 开启时为空的配置项填入的默认值；已填内容不覆盖。
const DEFAULT_TARGET_ACCURACY = 90;
const DEFAULT_MAX_ROUNDS = 5;

// 编辑模式：模型服务开关与配置创建后不可修改，模块整体禁用回显。
const props = defineProps<{ disabled?: boolean }>();

// 表单状态经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
// 两个开关均为可选能力开关，默认关闭，不设必填校验。
const preAnnotationEnabled = defineModel<boolean>("prelabelEnabled", {
  default: false,
});
const saltSelfLearningEnabled = defineModel<boolean>("iterationEnabled", {
  default: false,
});

// SALT 自主学习配置项：开关开启后展示并要求填写，默认为空由用户输入。
// 与旧版迭代配置一致，关闭开关仅隐藏输入、保留已填值，再次开启可继续编辑。
const targetAccuracy = defineModel<number | undefined>("targetAccuracy");
const maxRounds = defineModel<number | undefined>("maxRounds");

/** antd 开关 change 事件参数类型；统一收敛为布尔值，非布尔值按关闭处理。 */
function toSwitchBoolean(value: boolean | string | number): boolean {
  return typeof value === "boolean" ? value : false;
}

/** 更新达标准确度，仅接受数字；清空时置空留给后续必填校验，控件限 1～100 整数。 */
function handleAccuracyChange(value: unknown): void {
  targetAccuracy.value = typeof value === "number" ? value : undefined;
}

/** 更新轮数上限，仅接受数字；清空时置空留给后续必填校验，控件限正整数。 */
function handleRoundsChange(value: unknown): void {
  maxRounds.value = typeof value === "number" ? value : undefined;
}

/**
 * SALT 开关联动（仅用户点击触发，编辑回填不走此函数）：
 * 开启时强制开启模型预标注并锁定；准确度与轮数为空时填入默认值，不覆盖已填内容。
 * 关闭时不回退预标注（保持开启解锁可编辑），配置项隐藏但保留已填值。
 */
function handleSaltSwitchChange(value: boolean | string | number): void {
  // 临时诊断日志：定位联动失效层级，验证完成后整段删除。
  console.log("[SALT] 1.进入处理函数, 目标值 =", value);
  const enabled = toSwitchBoolean(value);
  saltSelfLearningEnabled.value = enabled;
  if (!enabled) {
    console.log("[SALT] 2.关闭动作, 跳过联动");
    return;
  }
  preAnnotationEnabled.value = true;
  console.log("[SALT] 3.预标注已置 true, 当前值 =", preAnnotationEnabled.value);
  if (targetAccuracy.value === undefined) {
    targetAccuracy.value = DEFAULT_TARGET_ACCURACY;
  }
  if (maxRounds.value === undefined) {
    maxRounds.value = DEFAULT_MAX_ROUNDS;
  }
  console.log("[SALT] 4.联动完成:", {
    prelabel: preAnnotationEnabled.value,
    accuracy: targetAccuracy.value,
    rounds: maxRounds.value,
  });
}

// 开关行配置：标签、悬浮提示、绑定状态与各自的可交互条件集中维护，模板只做简单渲染。
// 模型预标注在 SALT 开启期间锁定为开启态，其余开关仅受编辑模式禁用控制。
const switchItems = computed(() => [
  {
    key: "preAnnotation",
    label: t("projectManagement.create.fields.modelPreAnnotation"),
    hint: t("projectManagement.create.modelServiceHints.preAnnotation"),
    value: preAnnotationEnabled.value,
    disabled: props.disabled || saltSelfLearningEnabled.value,
    update: (value: boolean | string | number) => {
      preAnnotationEnabled.value = toSwitchBoolean(value);
    },
  },
  {
    key: "saltSelfLearning",
    label: t("projectManagement.create.fields.saltSelfLearning"),
    hint: t("projectManagement.create.modelServiceHints.saltSelfLearning"),
    value: saltSelfLearningEnabled.value,
    disabled: props.disabled,
    update: handleSaltSwitchChange,
  },
]);
</script>

<template>
  <div class="model-service-section">
    <!-- 两行开关占两列栅格的第一列（半宽），与上方模块列宽对齐。 -->
    <div class="mss-list">
      <div v-for="item in switchItems" :key="item.key" class="mss-item">
        <span class="mss-label font-base">
          {{ item.label }}
          <!-- 问号悬浮展示能力说明；使用默认深色气泡，悬停触发。 -->
          <a-tooltip :title="item.hint" placement="top">
            <QuestionCircleOutlined class="mss-hint-icon font-xs" />
          </a-tooltip>
        </span>
        <a-switch
          :checked="item.value"
          :disabled="item.disabled"
          @update:checked="item.update"
        />
      </div>
    </div>
    <!-- SALT 开启后展示两个必填配置项：标签在上、控件在下，与开关文案左对齐；
         容器不再嵌套 a-form，校验由页面级规则按字段 name 行内提示。 -->
    <div v-if="saltSelfLearningEnabled" class="mss-config">
      <a-form-item
        :label="t('projectManagement.create.fields.targetAccuracy')"
        name="targetAccuracy"
        required
      >
        <a-input-number
          :value="targetAccuracy"
          :min="1"
          :max="100"
          :precision="0"
          :disabled="disabled"
          @update:value="handleAccuracyChange"
        />
      </a-form-item>
      <a-form-item
        :label="t('projectManagement.create.fields.maxRounds')"
        name="maxRounds"
        required
      >
        <a-input-number
          :value="maxRounds"
          :min="1"
          :precision="0"
          :disabled="disabled"
          @update:value="handleRoundsChange"
        />
      </a-form-item>
    </div>
  </div>
</template>

<style scoped>
/* 模型服务：与上方模块共用两列栅格，保持与字段列对齐。 */
.mss-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

/* 两行开关固定在第一列上下堆叠：网格默认按行填充会把两项排成左右一行。 */
.mss-item {
  display: flex;
  grid-column: 1;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

/* 行距按设计稿 24px。 */
.mss-item + .mss-item {
  margin-top: 24px;
}

.mss-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--dm-text);
}

/* 问号图标弱化为辅助信息色并小于正文，悬浮时提示可交互。 */
.mss-hint-icon {
  color: var(--dm-text-3);
  cursor: help;
}

/* SALT 配置项区域：与开关行保持 24px 间距，占一列宽（400px）与其他模块输入对齐。 */
.mss-config {
  width: 400px;
  max-width: 100%;
  margin-top: 24px;
}

/* 数字输入占满表单项宽度；末项去掉默认下边距，避免模块卡片底部留白。 */
.mss-config :deep(.ant-input-number) {
  width: 100%;
}

.mss-config :deep(.ant-form-item:last-child) {
  margin-bottom: 0;
}

/* 窄屏时开关行退化为单列全宽。 */
@media (width <= 640px) {
  .mss-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
