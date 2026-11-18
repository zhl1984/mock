<script setup lang="ts">
import { computed, inject, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { Rule } from "ant-design-vue/es/form";
import { createScenarioApi, type ScenarioInput } from "@/api/scenario";
import { useScenarioStore } from "@/stores/scenario";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const store = useScenarioStore();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
/**
 * 表单草稿独立于共享缓存，仅在提交时生成清理后的输入。
 * 名称和描述长度遵循后端约定，不关联旧标签、规则和质量方案。
 */
const draft = reactive<ScenarioInput & { description: string }>({
  sceneName: "",
  description: "",
});
const submitting = ref(false);
// 创建成功是终态，即使缓存刷新或路由切换未完成也不再提交。
const created = ref(false);
const locked = computed(() => submitting.value || created.value);
// whitespace 拦截纯空白，实际提交仍统一去除首尾空格。
const rules = computed<Record<string, Rule[]>>(() => ({
  sceneName: [
    {
      required: true,
      whitespace: true,
      message: t("scenarioConfig.form.nameRequired"),
    },
  ],
}));
// 二级页沿用主布局，面包屑保留可返回列表的上级路径。
setLayoutPath?.(() => [
  { path: "/scenario-config", title: t("navigation.menus.scenarioConfig") },
  { path: route.fullPath, title: t("navigation.pages.scenarioCreate") },
]);

/** 取消返回列表，提交期间不允许离开当前操作。 */
function handleCancel(): void {
  if (!submitting.value) void router.push({ name: "scenario-config" });
}

/**
 * 表单校验成功后创建；刷新失败也不允许再次提交已创建记录。
 * 锁在第一个 await 前设置，覆盖同一事件周期的重复提交。
 * 写入失败保留草稿，成功后整体刷新共享配置集合。
 */
async function handleSubmit(): Promise<void> {
  if (locked.value || !draft.sceneName.trim()) return;
  submitting.value = true;
  try {
    await createScenarioApi({
      sceneName: draft.sceneName.trim(),
      description: draft.description.trim(),
    });
    created.value = true;
  } catch {
    // 请求层已提示失败，保留草稿并恢复提交状态。
    submitting.value = false;
    return;
  }
  message.success(t("scenarioConfig.feedback.saved"));
  // 写入已成功，查询失败仅影响缓存，不恢复创建按钮。
  try {
    await store.refresh();
  } catch {
    // 请求层已提示刷新失败，已创建记录仍返回列表，禁止重复提交。
    await router.push({ name: "scenario-config" });
    submitting.value = false;
    return;
  }
  submitting.value = false;
  await router.push({ name: "scenario-config" });
}
</script>

<template>
  <main class="scenario-create-page secondary-form-page flex-column">
    <div class="scr-body secondary-form-body flex-1 pd-t-24">
      <a-form
        id="scenario-create-form"
        :model="draft"
        :rules="rules"
        layout="vertical"
        size="middle"
        :disabled="locked"
        @finish="handleSubmit"
      >
        <a-form-item
          class="secondary-form-field"
          name="sceneName"
          :label="t('scenarioConfig.form.name')"
        >
          <a-input
            v-model:value="draft.sceneName"
            :maxlength="50"
            size="middle"
            :placeholder="t('scenarioConfig.form.namePlaceholder')"
          />
        </a-form-item>
        <a-form-item
          class="secondary-form-field"
          name="description"
          :label="t('scenarioConfig.form.description')"
        >
          <a-textarea
            v-model:value="draft.description"
            :maxlength="200"
            :placeholder="t('scenarioConfig.form.descriptionPlaceholder')"
            :rows="1"
          />
        </a-form-item>
      </a-form>
    </div>
    <!-- 底部按钮通过原生 form 关联执行同一校验流程，支持回车提交。 -->
    <footer class="scr-footer secondary-form-footer flex gap-8 pd-y-16">
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        :disabled="created"
        html-type="submit"
        form="scenario-create-form"
        >{{ t("scenarioConfig.actions.confirm") }}</a-button
      >
      <a-button size="large" :disabled="submitting" @click="handleCancel">{{
        t("scenarioConfig.actions.cancel")
      }}</a-button>
    </footer>
  </main>
</template>

<style scoped lang="less">
.scenario-create-page {
  height: 100%;
  min-height: 0;
}
/* 仅内容区滚动，底部操作区始终保留在页面可见范围。 */
.scr-body {
  min-height: 0;
  overflow-y: auto;
}
.scr-footer {
  flex-shrink: 0;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
</style>
