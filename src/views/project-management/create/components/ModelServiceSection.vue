<script setup lang="ts">
import { computed, ref } from "vue";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();

// 模型服务表单状态；v0.8 各模块设计完成后再统一聚合为页面草稿。
// 两个开关均为可选能力开关，默认关闭，不设必填校验。
const preAnnotationEnabled = ref<boolean>(false);
const saltSelfLearningEnabled = ref<boolean>(false);

/** antd 开关 change 事件参数类型；统一收敛为布尔值，非布尔值按关闭处理。 */
function toSwitchBoolean(value: boolean | string | number): boolean {
  return typeof value === "boolean" ? value : false;
}

// 开关行配置：标签、悬浮提示与绑定的开关状态集中维护，模板只做简单渲染。
const switchItems = computed(() => [
  {
    key: "preAnnotation",
    label: t("projectManagement.create.fields.modelPreAnnotation"),
    hint: t("projectManagement.create.modelServiceHints.preAnnotation"),
    value: preAnnotationEnabled.value,
    update: (value: boolean | string | number) => {
      preAnnotationEnabled.value = toSwitchBoolean(value);
    },
  },
  {
    key: "saltSelfLearning",
    label: t("projectManagement.create.fields.saltSelfLearning"),
    hint: t("projectManagement.create.modelServiceHints.saltSelfLearning"),
    value: saltSelfLearningEnabled.value,
    update: (value: boolean | string | number) => {
      saltSelfLearningEnabled.value = toSwitchBoolean(value);
    },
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
        <a-switch :checked="item.value" @update:checked="item.update" />
      </div>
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

/* 窄屏时开关行退化为单列全宽。 */
@media (width <= 640px) {
  .mss-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
