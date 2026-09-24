<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  UserSwitchOutlined,
  SearchOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons-vue";
import { assignAnnotationTaskApi } from "@/api/annotation-task";
import type { AnnotationTask } from "@/views/annotation-task/types";
import { getProjectMembersApi, type ProjectMember } from "@/api/project";

const props = defineProps<{
  open: boolean;
  projectCode: string;
  task?: AnnotationTask;
}>();
const emit = defineEmits<{ "update:open": [value: boolean]; assigned: [] }>();
const { t } = useI18n();
const members = shallowRef<ProjectMember[]>([]);
type TreeKey = string | number;
const selectedKeys = ref<TreeKey[]>([]);
/** 仅保留标注员，按用户 ID 去重并保持接口顺序。 */
const annotators = computed(() => {
  const seen = new Set<number>();
  return members.value.filter((member) => {
    if (member.memberRole !== "ANNOTATOR" || seen.has(member.userId))
      return false;
    seen.add(member.userId);
    return true;
  });
});
/** 选择只从标注员中解析，避免质检关系成为指派候选。 */
const selectedMember = computed(() =>
  annotators.value.find((member) => member.userId === selectedKeys.value[0]),
);
/** 指派接口接收用户 ID，而不是项目成员关系 ID。 */
const selectedId = computed(() => selectedMember.value?.userId);
const search = ref("");
const loading = ref(false);
const submitting = ref(false);
/** 按姓名筛选并平铺成员，当前处理人保留展示但不可选择。 */
const treeData = computed(() => {
  const keyword = search.value.trim();
  return annotators.value
    .filter((member) => !keyword || member.userName?.includes(keyword))
    .map((member) => ({
      key: member.userId,
      title: member.userName || "--",
      disabled: member.userId === props.task?.annotatorId,
    }));
});
/** 姓名缺失时仅显示占位符，不生成业务姓名。 */
const selectedName = computed(() => selectedMember.value?.userName || "--");

/** 提交任务负责人变更并关闭弹窗。 */
async function handleSubmit() {
  // 加载期间禁止旧选择提交，同时阻止快速连续点击重复请求。
  if (loading.value || submitting.value) return;
  if (!props.task?.id || !selectedId.value) {
    message.warning(t("projectManagement.detail.feedback.selectMember"));
    return;
  }
  if (props.task.annotatorId === selectedId.value) {
    message.warning(t("projectManagement.detail.feedback.sameAssignee"));
    return;
  }
  submitting.value = true;
  try {
    await assignAnnotationTaskApi(props.task.id, selectedId.value);
    message.success(
      t("projectManagement.detail.feedback.reassignSuccess", {
        name: selectedName.value,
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
/** 每次打开或项目切换时重新加载；关闭、重跑或卸载时使旧响应失效。 */
watch(
  [() => props.open, () => props.projectCode],
  async ([open, projectCode], _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    selectedKeys.value = [];
    search.value = "";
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
    :width="640"
    wrap-class-name="form-modal"
    @cancel="handleClose"
  >
    <template #title>
      <DmAppFormHeader class="pm-header" mode="create">
        <template #icon><UserSwitchOutlined /></template>
        <template #title>{{
          t("projectManagement.detail.reassign.title")
        }}</template>
        <template #subtitle>{{
          t("projectManagement.detail.reassign.subtitle", {
            name: props.task?.displayName || "--",
          })
        }}</template>
      </DmAppFormHeader>
    </template>
    <div class="reassign-modal-body">
      <a-input
        v-model:value="search"
        :placeholder="t('projectManagement.detail.reassign.searchPlaceholder')"
        allow-clear
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>
      <a-spin :spinning="loading">
        <a-tree
          v-if="treeData.length"
          v-model:selected-keys="selectedKeys"
          block-node
          :tree-data="treeData"
        />
        <a-empty
          v-else-if="!loading"
          class="m-y-24"
          :description="t('projectManagement.detail.reassign.empty')"
        />
      </a-spin>
      <div class="reassign-selected">
        <div class="reassign-user dm-tag-6">
          {{ t("projectManagement.detail.reassign.currentAssignee") }}
          <span class="font-bold">{{ props.task?.assigneeName || "--" }}</span>
        </div>
        <ArrowRightOutlined class="m-x-12" />
        <div class="reassign-user dm-tag-5">
          {{ t("projectManagement.detail.reassign.newAssignee") }}
          <span class="font-bold">{{ selectedName }}</span>
        </div>
      </div>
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
        >{{ t("projectManagement.detail.actions.confirmReassign") }}
      </a-button>
    </template>
  </a-modal>
</template>
<style scoped>
.reassign-modal-header {
  display: flex;
  gap: 16px;
  padding: 24px;
  border-bottom: 1px solid var(--dm-border-2);
  color: var(--dm-primary);
}
.reassign-modal-header h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 18px;
}
.reassign-modal-header p {
  margin: 6px 0 0;
  color: var(--dm-text-3);
  font-size: 13px;
}
.reassign-modal-body :deep(.ant-tree) {
  margin-top: 16px;
  height: 300px;
  overflow: auto;
}
.reassign-selected {
  margin-top: 16px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  font-size: 0.13rem;
}
.reassign-user {
  padding: 6px 12px;
  border-radius: 6px;
}
</style>
