<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import type { SelectProps } from "ant-design-vue";
import { assignTaskApi, type TaskWorkType } from "@/api/task";
import type { AnnotationTask } from "@/views/annotation-task/types";
import { getProjectMembersApi, type ProjectMember } from "@/api/project";

const props = defineProps<{
  open: boolean;
  projectCode: string;
  task?: AnnotationTask;
  /** 当前任务类型：决定候选成员角色与文案；缺省按标注任务处理。 */
  taskType?: TaskWorkType;
}>();
const emit = defineEmits<{ "update:open": [value: boolean]; assigned: [] }>();
const { t } = useI18n();
const members = shallowRef<ProjectMember[]>([]);
/** 选中的处理人用户 ID；指派接口接收用户 ID，而不是项目成员关系 ID。 */
const selectedId = ref<number>();
const loading = ref(false);
const submitting = ref(false);

/** 任务类型对应的候选成员角色：标注任务指派标注员，审核任务指派审核员。 */
const MEMBER_ROLE_BY_TASK_TYPE: Record<
  TaskWorkType,
  ProjectMember["memberRole"]
> = {
  annotation: "ANNOTATOR",
  review: "QUALITY",
};
/** 当前任务类型对应的候选成员角色；未传任务类型时按标注任务处理。 */
const assigneeRole = computed(
  () => MEMBER_ROLE_BY_TASK_TYPE[props.taskType ?? "annotation"],
);

/** 按任务类型读取角色相关的国际化文案（标注/审核两套）。 */
function roleText(annotationKey: string, reviewKey: string): string {
  return t(props.taskType === "review" ? reviewKey : annotationKey);
}
/** 字段标签随任务类型切换：标注任务展示标注员，审核任务展示审核员。 */
const memberLabelText = computed(() =>
  roleText(
    "projectManagement.detail.reassign.memberLabel",
    "projectManagement.detail.reassign.reviewerMemberLabel",
  ),
);
/** 下拉空态文案随任务类型切换。 */
const emptyText = computed(() =>
  roleText(
    "projectManagement.detail.reassign.empty",
    "projectManagement.detail.reassign.reviewerEmpty",
  ),
);

type MemberOption = NonNullable<SelectProps["options"]>[number];
/** 仅保留任务类型对应角色（标注员/审核员）的成员，按用户 ID 去重并保持接口顺序；当前处理人置灰禁选。 */
const memberOptions = computed<MemberOption[]>(() => {
  const seen = new Set<number>();
  return members.value
    .filter((member) => {
      if (member.memberRole !== assigneeRole.value || seen.has(member.userId))
        return false;
      seen.add(member.userId);
      return true;
    })
    .map((member) => ({
      value: member.userId,
      label: member.userName || DEFAULT_EMPTY_TEXT,
      disabled: member.userId === props.task?.annotatorId,
    }));
});

/** 下拉按姓名模糊过滤，忽略首尾空格；质检员已被选项过滤天然搜不到。 */
function handleFilterMember(
  input: string,
  option: { label?: unknown },
): boolean {
  return String(option?.label ?? "").includes(input.trim());
}

/** 用户 ID 对应的姓名；姓名缺失时仅展示占位符，不生成业务姓名。 */
function getMemberName(userId: number): string {
  return (
    members.value.find((member) => member.userId === userId)?.userName ||
    DEFAULT_EMPTY_TEXT
  );
}

/** 提交任务负责人变更并关闭弹窗。 */
async function handleSubmit() {
  // 加载期间禁止旧选择提交，同时阻止快速连续点击重复请求。
  if (loading.value || submitting.value) return;
  if (!props.task?.id || !selectedId.value) {
    message.warning(
      roleText(
        "projectManagement.detail.feedback.selectMember",
        "projectManagement.detail.feedback.selectReviewer",
      ),
    );
    return;
  }
  if (props.task.annotatorId === selectedId.value) {
    message.warning(t("projectManagement.detail.feedback.sameAssignee"));
    return;
  }
  const taskId = Number(props.task.id);
  // 任务 ID 异常属于数据异常，按重新指派失败提示处理，不发起请求。
  if (!Number.isSafeInteger(taskId)) {
    message.error(t("projectManagement.detail.feedback.reassignFailed"));
    return;
  }
  submitting.value = true;
  try {
    await assignTaskApi(taskId, selectedId.value);
    message.success(
      t("projectManagement.detail.feedback.reassignSuccess", {
        name: getMemberName(selectedId.value),
      }),
    );
    emit("assigned");
    emit("update:open", false);
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.detail.feedback.reassignFailed"),
    );
  } finally {
    submitting.value = false;
  }
}
/** 提交期间保持上下文稳定，避免异步结果关闭后续打开的弹窗。 */
function handleClose() {
  if (submitting.value) return;
  emit("update:open", false);
}
/** 每次打开或项目切换时重新加载并清空选择；关闭、重跑或卸载时使旧响应失效。 */
watch(
  [() => props.open, () => props.projectCode],
  async ([open, projectCode], _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    selectedId.value = undefined;
    members.value = [];
    loading.value = false;
    if (!open || !projectCode) return;
    loading.value = true;
    try {
      const result = await getProjectMembersApi(projectCode);
      if (active) members.value = result;
    } catch (error) {
      if (active) {
        message.error(
          error instanceof Error
            ? error.message
            : t("projectManagement.detail.feedback.memberLoadFailed"),
        );
      }
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);
</script>
<template>
  <a-modal
    :open="open"
    :width="520"
    wrap-class-name="form-modal"
    @cancel="handleClose"
  >
    <template #title>{{
      t("projectManagement.detail.reassign.title")
    }}</template>
    <div class="reassign-form">
      <div class="reassign-label">{{ memberLabelText }}</div>
      <a-select
        v-model:value="selectedId"
        class="reassign-select"
        :options="memberOptions"
        :placeholder="
          t('projectManagement.detail.reassign.assigneePlaceholder')
        "
        :loading="loading"
        :not-found-content="emptyText"
        show-search
        :filter-option="handleFilterMember"
      />
    </div>
    <template #footer>
      <a-button :disabled="submitting" @click="handleClose">
        {{ t("projectManagement.detail.actions.cancel") }}
      </a-button>
      <a-button
        type="primary"
        :loading="submitting"
        :disabled="loading"
        @click="handleSubmit"
        >{{ t("projectManagement.detail.actions.confirm") }}
      </a-button>
    </template>
  </a-modal>
</template>
<style scoped>
/* 弹窗正文仅一个处理人字段，沿用表单弹窗统一的垂直 Label + 控件布局。 */
.reassign-label {
  margin-bottom: 8px;
  color: var(--dm-text);
  font-size: 0.14rem;
  font-weight: 500;
}

.reassign-select {
  width: 100%;
}
</style>
