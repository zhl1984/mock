<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useMemberStore, type MemberTreeNode } from "@/stores/member";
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
}>();
const { t } = useI18n();
const memberStore = useMemberStore();
const loading = ref(false);
const loadError = ref(false);
const validationError = ref("");
const form = ref<ProjectMemberForm>({
  memberUserIds: [...props.modelValue.memberUserIds],
});

watch(
  () => props.modelValue,
  (value) => {
    form.value = { memberUserIds: [...value.memberUserIds] };
  },
  { deep: true },
);

function toTree(nodes: readonly MemberTreeNode[]) {
  return nodes.map((node) =>
    node.nodeType === "group"
      ? {
          key: `group-${node.key}`,
          title: node.label,
          children: toTree(node.children),
        }
      : { key: node.key, title: node.label },
  );
}

const memberTree = computed(() => toTree(memberStore.tree));

async function loadMembers(): Promise<void> {
  loading.value = true;
  loadError.value = false;
  try {
    await memberStore.initialize();
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

function handleCheck(
  keys: (string | number)[] | { checked: (string | number)[] },
) {
  const checked = Array.isArray(keys) ? keys : keys.checked;
  form.value.memberUserIds = checked.filter(
    (key): key is number => typeof key === "number",
  );
  validationError.value = "";
}

async function validate(): Promise<void> {
  if (loading.value || loadError.value) {
    const error = t("projectManagement.createPage.membersLoadFailed");
    validationError.value = error;
    message.error(error);
    throw new Error(error);
  }
  if (!form.value.memberUserIds.length) {
    const error = t("projectManagement.createPage.membersRequired");
    validationError.value = error;
    message.error(error);
    throw new Error(error);
  }
  validationError.value = "";
}

function getForm(): ProjectMemberForm {
  return { memberUserIds: [...form.value.memberUserIds] };
}

defineExpose<ProjectStepExpose<ProjectMemberForm>>({ validate, getForm });
void loadMembers();
</script>

<template>
  <div class="project-member-config">
    <strong>{{ t("projectManagement.createPage.membersTitle") }}</strong>
    <p class="pmc-hint">{{ t("projectManagement.createPage.membersHint") }}</p>
    <a-alert
      v-if="loadError"
      type="error"
      :message="t('projectManagement.createPage.membersLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadMembers">{{
          t("projectManagement.createPage.retry")
        }}</a-button>
      </template>
    </a-alert>
    <a-spin :spinning="loading">
      <section class="pmc-tree">
        <strong>{{ t("projectManagement.createPage.memberList") }}</strong>
        <a-tree
          v-if="!loading"
          checkable
          block-node
          default-expand-all
          :checked-keys="form.memberUserIds"
          :tree-data="memberTree"
          :disabled="mode === 'view' || loadError"
          @check="handleCheck"
        />
      </section>
    </a-spin>
    <p v-if="validationError" role="alert" class="pmc-error">
      {{ validationError }}
    </p>
  </div>
</template>

<style scoped>
.pmc-hint {
  margin: 8px 0 16px;
  color: var(--dm-text-2);
}
.pmc-tree {
  min-height: 180px;
  max-height: 320px;
  overflow-y: auto;
  padding: 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.pmc-error {
  margin: 12px 0 0;
  color: var(--dm-error);
}
</style>
