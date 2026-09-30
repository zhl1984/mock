<script setup lang="ts">
import {
  AuditOutlined,
  FormOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useProjectMembers } from "../members-state";
import type {
  ProjectFormDraft,
  ProjectMemberForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectMemberForm;
  draft: ProjectFormDraft;
  ownerUserId: number | undefined;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: ProjectMemberForm];
  "update:ownerUserId": [value: number | undefined];
}>();
const { t } = useI18n();
// 成员分配和负责人共用环节卡片，分别回写成员草稿与基础草稿。
const {
  activeFlow,
  activeIds,
  activeTitle,
  annotatorCount,
  disabled,
  flowItems,
  getForm,
  handleFlowChange,
  handleOwnerCheck,
  loadError,
  loadMemberContext,
  loading,
  ownerIds,
  ownerTreeData,
  qualitySelectedCount,
  summaryLevels,
  treeData,
  validate,
  validationError,
} = useProjectMembers(
  props,
  (value) => emit("update:modelValue", value),
  (value) => emit("update:ownerUserId", value),
);

/** 勾选新成员时只回写当前节点，从而取消上一次勾选。 */
function onOwnerCheck(
  _keys: unknown,
  info: { checked?: boolean; node: { key: string | number } },
): void {
  handleOwnerCheck(info.checked === true, info.node.key);
}

defineExpose<ProjectStepExpose<ProjectMemberForm>>({ validate, getForm });
</script>
<template>
  <a-spin class="project-member-step" :spinning="loading">
    <div class="pm-members">
      <nav
        class="pm-flow"
        :aria-label="t('projectManagement.modal.members.flowLabel')"
      >
        <button
          v-for="item in flowItems"
          :key="item.key"
          type="button"
          class="pm-flow-item"
          :class="item.classes"
          @click="handleFlowChange(item.key)"
        >
          <span class="pm-flow-dot font-xs">
            <UserOutlined v-if="item.key === 'owner'" />
            <FormOutlined v-else-if="item.key === 'annotator'" />
            <AuditOutlined v-else />
          </span>
          <span>{{ item.label }}</span>
        </button>
      </nav>
      <section class="pm-member-tree-panel">
        <header class="pm-tree-header">
          <h3>{{ activeTitle }}</h3>
        </header>
        <a-alert v-if="loadError" type="error" :message="loadError" show-icon>
          <template #action>
            <a-button
              size="small"
              :loading="loading"
              @click="loadMemberContext"
            >
              {{ t("projectManagement.modal.members.retry") }}
            </a-button>
          </template>
        </a-alert>
        <a-empty
          v-else-if="!loading && !treeData.length"
          :description="t('projectManagement.modal.members.empty')"
        />
        <a-tree
          v-else-if="!loading && activeFlow === 'owner'"
          :checked-keys="ownerIds"
          :tree-data="ownerTreeData"
          :disabled="disabled"
          checkable
          check-strictly
          default-expand-all
          @check="onOwnerCheck"
        />
        <a-tree
          v-else-if="!loading"
          v-model:checked-keys="activeIds"
          checkable
          :tree-data="treeData"
          :disabled="disabled"
          default-expand-all
        />
      </section>
    </div>
    <div class="pm-member-summary">
      <span>{{ t("projectManagement.modal.members.summaryPrefix") }}</span>
      <strong class="m-x-4 pm-member-count">{{ annotatorCount }}</strong>
      <span
        >{{ t("projectManagement.modal.members.annotatorUnit") }}；{{
          t("projectManagement.modal.members.qualityTotalPrefix")
        }}</span
      >
      <strong class="m-x-4 pm-member-count">{{ qualitySelectedCount }}</strong>
      <span>{{ t("projectManagement.modal.members.qualityTotalSuffix") }}</span>
      <template v-for="item in summaryLevels" :key="item.level">
        <span>，{{ item.name }} </span>
        <strong class="m-x-4 pm-member-count">{{ item.count }}</strong>
        <span>{{ t("projectManagement.modal.members.personUnit") }}</span>
      </template>
      <span>。</span>
    </div>
    <div v-if="validationError" class="pm-member-error m-t-8" role="alert">
      {{ validationError }}
    </div>
  </a-spin>
</template>
<style scoped>
.project-member-step {
  width: 100%;
}
.pm-members {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  grid-template-rows: 300px;
  gap: 24px;
}
.pm-flow {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  overflow-y: auto;
}
.pm-flow-item {
  display: flex;
  align-items: center;
  gap: 10px;
  background: transparent;
  color: var(--dm-text-2);
  padding: 10px 12px;
  border-radius: 6px;
  text-align: left;
  cursor: pointer;
  border: 1px solid var(--dm-border-2);
}
.pm-flow-item:hover {
  background: color-mix(in srgb, var(--dm-primary) 8%, transparent);
  border-color: var(--dm-primary-border);
}
.pm-flow-item--active {
  background: color-mix(in srgb, var(--dm-primary) 14%, transparent);
  color: var(--dm-primary);
  font-weight: 600;
  border-color: var(--dm-primary-border);
}
.pm-flow-item--error {
  border-color: var(--dm-error);
}
.pm-flow-dot {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--dm-bg-layout);
}
.pm-flow-item span:last-child {
  overflow-wrap: anywhere;
}
.pm-member-tree-panel {
  min-width: 0;
  height: 100%;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  padding: 8px 16px;
  display: flex;
  flex-direction: column;
}
.pm-tree-header h3 {
  margin: 0 0 16px;
}
.pm-member-tree-panel :deep(.ant-tree) {
  flex: 1;
  height: 0;
  overflow: auto;
}
.pm-member-summary {
  margin-top: 16px;
  color: var(--dm-text-2);
}
.pm-member-count {
  color: var(--dm-primary);
}
.pm-member-error {
  color: var(--dm-error);
}
@media (width <= 640px) {
  .pm-members {
    grid-template-columns: 1fr;
    grid-template-rows: auto 300px;
    gap: 16px;
  }
  .pm-flow {
    flex-direction: row;
    overflow-x: auto;
  }
  .pm-flow-item {
    flex-shrink: 0;
  }
}
</style>
