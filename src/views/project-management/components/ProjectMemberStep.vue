<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useMemberStore, type MemberTreeNode } from "@/stores/member";
import { useQualityPlanStore } from "@/stores/quality-plan";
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
const qualityPlanStore = useQualityPlanStore();
const loading = ref(false);
const loadError = ref(false);
const validationError = ref("");
const form = ref<ProjectMemberForm>({
  memberUserIds: [...props.modelValue.memberUserIds],
  annotatorUserId: props.modelValue.annotatorUserId,
  reviewerUserIds: [...(props.modelValue.reviewerUserIds ?? [])],
});

watch(
  () => props.modelValue,
  (value) => {
    form.value = {
      memberUserIds: [...value.memberUserIds],
      annotatorUserId: value.annotatorUserId,
      reviewerUserIds: [...(value.reviewerUserIds ?? [])],
    };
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

const reviewerCount = computed(() => {
  const qualityPlanId = props.draft.qualityPlan.qualityPlanId;
  const selectedPlan = qualityPlanStore.qualityPlans.find(
    (plan) => plan.id === qualityPlanId,
  );
  return Math.max(1, selectedPlan?.levelCount ?? 1);
});
const reviewerIndexes = computed(() =>
  Array.from({ length: reviewerCount.value }, (_, index) => index),
);
const reviewerLevelNames = [
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
];

function getReviewerLabel(index: number): string {
  if (index === 0) return t("projectManagement.createPage.membersRoleReviewer");

  return t("projectManagement.createPage.membersRoleReviewerWithIndex", {
    index: reviewerLevelNames[index] ?? index + 1,
  });
}

function syncAssignedMembers() {
  const assignedIds = [
    form.value.annotatorUserId,
    ...form.value.reviewerUserIds,
  ].filter((id): id is number => typeof id === "number");
  form.value.memberUserIds = Array.from(
    new Set([...form.value.memberUserIds, ...assignedIds]),
  );
}

function checkedMemberIds(
  keys: (string | number)[] | { checked: (string | number)[] },
): number[] {
  const checked = Array.isArray(keys) ? keys : keys.checked;
  return checked.filter((key): key is number => typeof key === "number");
}

function getAnnotatorCheckedKeys(): number[] {
  return typeof form.value.annotatorUserId === "number"
    ? [form.value.annotatorUserId]
    : [];
}

function getReviewerCheckedKeys(index: number): number[] {
  const reviewerId = form.value.reviewerUserIds[index];
  return typeof reviewerId === "number" ? [reviewerId] : [];
}

function handleAnnotatorCheck(
  keys: (string | number)[] | { checked: (string | number)[] },
) {
  form.value.annotatorUserId = checkedMemberIds(keys).at(-1);
  syncAssignedMembers();
  validationError.value = "";
}

function handleReviewerCheck(
  index: number,
  keys: (string | number)[] | { checked: (string | number)[] },
) {
  form.value.reviewerUserIds[index] = checkedMemberIds(keys).at(-1);
  syncAssignedMembers();
  validationError.value = "";
}

watch(
  reviewerCount,
  (count) => {
    const currentReviewers = form.value.reviewerUserIds;
    form.value.reviewerUserIds = Array.from(
      { length: count },
      (_, index) => currentReviewers[index],
    );
  },
  { immediate: true },
);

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
  return {
    memberUserIds: [...form.value.memberUserIds],
    annotatorUserId: form.value.annotatorUserId,
    reviewerUserIds: [...form.value.reviewerUserIds],
  };
}

defineExpose<ProjectStepExpose<ProjectMemberForm>>({ validate, getForm });
void loadMembers();
</script>

<template>
  <div class="project-member-config">
    <strong>{{ t("projectManagement.createPage.membersTitle") }}</strong>
    <p class="pmc-hint">{{ t("projectManagement.createPage.membersHint") }}</p>
    <section class="pmc-role-config">
      <div class="pmc-role-selectors pmc-role-selectors--horizontal">
        <section class="pmc-role-tree">
          <label class="pmc-role-label">{{
            t("projectManagement.createPage.membersRoleAnnotator")
          }}</label>
          <section class="pmc-member-picker">
            <strong class="pmc-member-picker__title">
              {{ t("projectManagement.createPage.memberList") }}
            </strong>
            <a-tree
              checkable
              block-node
              default-expand-all
              :tree-data="memberTree"
              :checked-keys="getAnnotatorCheckedKeys()"
              :disabled="mode === 'view' || loading || loadError"
              @check="handleAnnotatorCheck"
            />
          </section>
        </section>
        <div
          v-for="index in reviewerIndexes"
          :key="`reviewer-${index}`"
          class="pmc-role-tree"
        >
          <label class="pmc-role-label">{{ getReviewerLabel(index) }}</label>
          <section class="pmc-member-picker">
            <strong class="pmc-member-picker__title">
              {{ t("projectManagement.createPage.memberList") }}
            </strong>
            <a-tree
              checkable
              block-node
              default-expand-all
              :tree-data="memberTree"
              :checked-keys="getReviewerCheckedKeys(index)"
              :disabled="mode === 'view' || loading || loadError"
              @check="(keys) => handleReviewerCheck(index, keys)"
            />
          </section>
        </div>
      </div>
    </section>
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
.pmc-role-config {
  margin-bottom: 16px;
}
.pmc-role-selectors {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 12px;
}
.pmc-role-selectors--horizontal {
  flex-wrap: nowrap;
  max-width: 100%;
  overflow-x: auto;
  padding-bottom: 4px;
}
.pmc-role-tree {
  flex: 0 0 280px;
}
.pmc-role-label {
  display: flex;
  margin-bottom: 10px;
  color: var(--dm-text-2);
  font-size: 13px;
  font-weight: 600;
}
.pmc-member-picker {
  min-height: 152px;
  max-height: 220px;
  overflow-y: auto;
  padding: 12px 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.pmc-member-picker__title {
  display: block;
  margin-bottom: 10px;
}
.pmc-error {
  margin: 12px 0 0;
  color: var(--dm-error);
}
@media (width <= 640px) {
  .pmc-role-selectors {
    flex-wrap: wrap;
  }
  .pmc-role-selectors--horizontal {
    flex-wrap: nowrap;
  }
}
</style>
