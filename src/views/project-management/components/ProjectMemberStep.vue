<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { message } from "ant-design-vue";
import type { DataNode } from "ant-design-vue/es/tree";
import { useI18n } from "vue-i18n";
import { useMemberStore, type MemberTreeNode } from "@/stores/member";
import { useQualityPlanStore } from "@/stores/quality-plan";
import { getProjectReviewerCount, PROJECT_REVIEWER_KEYS } from "../utils";
import type {
  ProjectFormDraft,
  ProjectDetailDisplay,
  ProjectDetailChanges,
  ProjectMemberForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectMemberForm;
  draft: ProjectFormDraft;
  snapshot?: ProjectDetailDisplay;
  editable?: boolean;
}>();
const { t } = useI18n();
const memberStore = useMemberStore();
const qualityPlanStore = useQualityPlanStore();
const loading = ref(false);
const loadError = ref(false);
const validationError = ref("");
// 详情使用完整角色数组，避免保存日期或描述时丢失同一角色的其他成员。
const detailAssignments = ref({
  annotatorUserIds: [...(props.snapshot?.annotatorUserIds ?? [])],
  qualityUserIds: Object.fromEntries(
    Object.entries(props.snapshot?.qualityUserIds ?? {}).map(([key, ids]) => [
      key,
      [...ids],
    ]),
  ),
});
const memberPickerDisabled = computed(
  () =>
    (props.mode === "view" && !props.editable) ||
    loading.value ||
    loadError.value,
);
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

/** 按已有分组转换成员树；详情优先使用保存时的成员名称。 */
function toTree(nodes: readonly MemberTreeNode[]): DataNode[] {
  return nodes.map((node) =>
    node.nodeType === "group"
      ? {
          key: `group-${node.key}`,
          title: node.label,
          children: toTree(node.children),
        }
      : {
          key: node.key,
          title: props.snapshot?.memberNames?.[node.key] ?? node.label,
        },
  );
}

const memberTree = computed(() => {
  const tree = toTree(memberStore.tree);
  // 已分配人员可能已不在当前成员列表，补充展示节点但不修改全局成员树。
  if (props.mode === "view") {
    const currentIds = new Set(
      memberStore.tree.flatMap((node) =>
        node.nodeType === "group"
          ? node.children.map((child) => child.key)
          : [node.key],
      ),
    );
    for (const id of props.modelValue.memberUserIds) {
      if (!currentIds.has(id))
        tree.push({
          key: id,
          title: props.snapshot?.memberNames?.[id] ?? `#${id}`,
        });
    }
  }
  return tree;
});

const reviewerCount = computed(() => {
  // 快照包含空节点及历史分配，不能用当前方案覆盖保存时的审核层级。
  if (props.mode === "view" && props.snapshot)
    return getProjectReviewerCount(props.snapshot);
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

/** 详情返回可修改的完整成员数组，新建保持原单选规则。 */
function getAnnotatorCheckedKeys(): number[] {
  if (props.mode === "view") return detailAssignments.value.annotatorUserIds;
  return typeof form.value.annotatorUserId === "number"
    ? [form.value.annotatorUserId]
    : [];
}

/** 每层审核独立回显，不因修改其他层而截断已分配成员。 */
function getReviewerCheckedKeys(index: number): number[] {
  if (props.mode === "view")
    return (
      detailAssignments.value.qualityUserIds[PROJECT_REVIEWER_KEYS[index]] ?? []
    );
  const reviewerId = form.value.reviewerUserIds[index];
  return typeof reviewerId === "number" ? [reviewerId] : [];
}

/** 详情允许修改完整勾选集合，新建沿用最后勾选的一名标注员。 */
function handleAnnotatorCheck(
  keys: (string | number)[] | { checked: (string | number)[] },
) {
  if (memberPickerDisabled.value) return;
  if (props.mode === "view") {
    detailAssignments.value.annotatorUserIds = checkedMemberIds(keys);
    validationError.value = "";
    return;
  }
  form.value.annotatorUserId = checkedMemberIds(keys).at(-1);
  syncAssignedMembers();
  validationError.value = "";
}

/** 只更新指定层级，保留其他层级及其多人成员分配。 */
function handleReviewerCheck(
  index: number,
  keys: (string | number)[] | { checked: (string | number)[] },
) {
  if (memberPickerDisabled.value) return;
  if (props.mode === "view") {
    detailAssignments.value.qualityUserIds[PROJECT_REVIEWER_KEYS[index]] =
      checkedMemberIds(keys);
    validationError.value = "";
    return;
  }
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

/** 加载失败不提交；详情按当前勾选集合检查，不使用旧的成员汇总。 */
async function validate(): Promise<void> {
  if (loading.value || loadError.value) {
    const error = t("projectManagement.createPage.membersLoadFailed");
    validationError.value = error;
    message.error(error);
    throw new Error(error);
  }
  const ids =
    props.mode === "view"
      ? [
          ...detailAssignments.value.annotatorUserIds,
          ...Object.values(detailAssignments.value.qualityUserIds).flat(),
        ]
      : form.value.memberUserIds;
  if (!ids.length) {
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

/** 保存角色分配及可用成员名称，只返回副本，不修改项目或全局 Store。 */
function getAssignments(): Pick<
  ProjectDetailChanges,
  "annotatorUserIds" | "qualityUserIds" | "memberNames"
> {
  const memberNames = { ...props.snapshot?.memberNames };
  for (const node of memberStore.tree) {
    const members = node.nodeType === "group" ? node.children : [node];
    for (const member of members) memberNames[member.key] = member.label;
  }
  return {
    annotatorUserIds: [...detailAssignments.value.annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(detailAssignments.value.qualityUserIds).map(
        ([key, ids]) => [key, [...ids]],
      ),
    ),
    memberNames,
  };
}

defineExpose<
  ProjectStepExpose<ProjectMemberForm> & {
    getAssignments: typeof getAssignments;
  }
>({ validate, getForm, getAssignments });
// 可编辑详情也加载候选成员，仍补齐不在当前列表中的历史成员。
if (props.mode !== "view" || props.editable) void loadMembers();
</script>

<template>
  <div class="project-member-config">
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
              :disabled="memberPickerDisabled"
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
              :disabled="memberPickerDisabled"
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
.pmc-role-config {
  margin-bottom: 16px;
}
.pmc-role-selectors {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.pmc-role-selectors--horizontal {
  flex-wrap: nowrap;
  max-width: 100%;
  overflow-x: auto;
  padding-bottom: 4px;
}
.pmc-role-tree {
  width: 400px;
  flex: 0 0 400px;
}
.pmc-role-label {
  display: flex;
  margin-bottom: 10px;
  color: var(--dm-text-2);
  font-size: 13px;
  font-weight: 600;
}
.pmc-member-picker {
  box-sizing: border-box;
  width: 100%;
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
