<script setup lang="ts">
import { DeleteOutlined, EditOutlined } from "@ant-design/icons-vue";
import { Modal, message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  createWorkGroupApi,
  deleteWorkGroupApi,
  getWorkGroupListApi,
  updateWorkGroupApi,
  type WorkGroupDto,
} from "@/api/member-management";
import type { WorkGroup } from "../data";
import { onMounted, ref, watch } from "vue";
import AddGroupModal from "./AddGroupModal.vue";

const { t } = useI18n();
const props = defineProps<{ refreshKey?: number }>();
const editingGroup = ref<WorkGroup | null>(null);
const modalOpen = ref(false);
const groups = ref<WorkGroupView[]>([]);
const loading = ref(false);

interface WorkGroupView extends WorkGroup {
  id: number;
}

/** 将接口分组映射为当前卡片组件使用的展示结构。 */
function mapGroup(group: WorkGroupDto): WorkGroupView {
  return {
    id: group.id,
    name: group.groupName,
    usage: group.groupType === "ANNOTATION" ? "annotation" : "quality",
    status: group.memberCount > 0 ? "inUse" : "active",
    description: group.description ?? "",
    memberIds: group.members.map((member) => String(member.id)),
    members: group.members.map((member) => member.userName),
  };
}

/** 加载工作分组列表，页面不再依赖 data.ts 中的演示分组。 */
async function loadGroups(): Promise<void> {
  loading.value = true;
  try {
    groups.value = (await getWorkGroupListApi()).map(mapGroup);
  } finally {
    loading.value = false;
  }
}

/** 打开编辑弹窗并将当前分组传入表单。 */
function handleEdit(group: WorkGroup): void {
  editingGroup.value = group;
  modalOpen.value = true;
}

/** 接收编辑提交事件；接口接入前仅关闭弹窗。 */
async function handleSubmit(form: {
  description: string;
  memberIds: string[];
  name: string;
  usage: "annotation" | "quality";
}): Promise<void> {
  const input = {
    description: form.description || undefined,
    groupName: form.name,
    groupType: form.usage === "annotation" ? "ANNOTATION" : "QUALITY",
  } as const;
  const group = editingGroup.value as WorkGroupView | null;
  try {
    const saved = group
      ? await updateWorkGroupApi(group.id, {
          ...input,
          memberIds: form.memberIds.map(Number),
        })
      : await createWorkGroupApi(input);
    if (!group && form.memberIds.length) {
      await updateWorkGroupApi(saved.id, {
        ...input,
        memberIds: form.memberIds.map(Number),
      });
    }
    modalOpen.value = false;
    editingGroup.value = null;
    await loadGroups();
    message.success(t("memberManagement.feedback.groupSaved"));
  } catch (error: unknown) {
    message.error(error instanceof Error ? error.message : t("memberManagement.feedback.operationFailed"));
  }
}

/** 删除前展示不可逆影响说明，接口接入前确认操作仅关闭提示框。 */
function handleDelete(group: WorkGroupView): void {
  Modal.confirm({
    title: t("memberManagement.groupDeleteConfirm.title"),
    content: t("memberManagement.groupDeleteConfirm.content", {
      name: group.name,
    }),
    okText: t("memberManagement.groupDeleteConfirm.confirm"),
    cancelText: t("memberManagement.groupDeleteConfirm.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: async () => {
      try {
        await deleteWorkGroupApi(group.id);
        await loadGroups();
        message.success(t("memberManagement.feedback.groupDeleted"));
      } catch (error: unknown) {
        message.error(error instanceof Error ? error.message : t("memberManagement.feedback.operationFailed"));
      }
    },
  });
}

onMounted(loadGroups);
watch(() => props.refreshKey, loadGroups);
</script>

<template>
  <a-card :bordered="false" class="group-list-card"
    ><div class="group-list-heading">
      <h2>{{ t("memberManagement.groupListTitle") }}</h2>
      <p>{{ t("memberManagement.groupListDescription") }}</p>
    </div>
    <a-spin :spinning="loading">
      <div v-if="groups.length" class="group-grid">
        <a-card
          v-for="group in groups"
          :key="group.id"
          :bordered="false"
          class="group-item"
          ><div class="group-item-head">
            <div class="group-item-title">
              <div class="group-name-row">
                <strong>{{ group.name }}</strong
                ><a-tag class="group-usage">{{
                  t(`memberManagement.groupUsage.${group.usage}`)
                }}</a-tag>
              </div>
              <span v-if="group.description">{{ group.description }}</span>
            </div>
            <div class="group-actions">
              <a-button
                type="text"
                :aria-label="t('memberManagement.groupEdit')"
                @click="handleEdit(group)"
                ><EditOutlined /></a-button
              ><a-button
                type="text"
                :aria-label="t('memberManagement.groupDelete')"
                @click="handleDelete(group)"
                ><DeleteOutlined
              /></a-button>
            </div>
          </div>
          <div class="group-item-foot">
            <span class="group-member-count">{{
              t("memberManagement.groupMemberCount", {
                count: group.members.length,
              })
            }}</span>
            <div class="group-members">
              <a-tag
                v-for="member in group.members"
                :key="member"
                class="group-member-chip"
                >{{ member }}</a-tag
              >
            </div>
          </div></a-card
        >
      </div>
      <a-empty
        v-else
        class="group-empty"
        :description="t('memberManagement.groupEmpty')"
      /> </a-spin
  ></a-card>
  <AddGroupModal
    v-model:open="modalOpen"
    :group="editingGroup"
    @submit="handleSubmit"
  />
</template>

<style scoped lang="less">
.group-list-card {
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}
.group-list-card :deep(.ant-card-body) {
  padding: 0;
}
.group-list-heading {
  padding: 22px 24px 18px;
  border-bottom: 1px solid var(--dm-border-2);
}
.group-list-heading h2 {
  margin: 0;
  font-size: 0.18rem;
  line-height: 1.35;
}
.group-list-heading p {
  margin: 6px 0 0;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.group-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding: 16px 20px 20px;
}
.group-empty {
  min-height: 260px;
  padding: 64px 20px;
}
.group-item {
  border: 1px solid var(--dm-border-2);
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;
}
.group-item:hover {
  border-color: var(--dm-primary-border);
  box-shadow: 0 8px 20px rgb(47 99 217 / 10%);
  transform: translateY(-1px);
}
.group-item :deep(.ant-card-body) {
  display: grid;
  gap: 20px;
  min-height: 174px;
  padding: 20px 20px 18px;
}
.group-item-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}
.group-item-title {
  display: grid;
  gap: 7px;
  min-width: 0;
}
.group-name-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.group-name-row strong {
  font-size: 0.17rem;
  line-height: 1.35;
}
.group-item-title > span {
  color: var(--dm-text-2);
  font-size: 0.12rem;
  line-height: 1.5;
}
.group-name-row .ant-tag {
  margin: 0;
  border: 0;
  height: 21px;
  line-height: 21px;
  font-size: 0.12rem;
}
.group-usage {
  background: var(--dm-primary-bg);
  color: var(--dm-link);
}
.group-status.active {
  background: var(--dm-success-bg);
  color: #2f8f67;
}
.group-status.inUse {
  background: var(--dm-warning-bg);
  color: #c48a2a;
}
.group-actions {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.group-actions .ant-btn {
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--dm-text-3);
}
.group-item-foot {
  display: grid;
  gap: 9px;
}
.group-member-count {
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.group-members {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.group-member-chip {
  margin: 0;
  min-height: 28px;
  padding: 0 11px;
  border: 1px solid var(--dm-border-2);
  border-radius: 14px;
  background: var(--dm-fill-4);
  color: var(--dm-text-2);
  line-height: 26px;
}
@media (max-width: 720px) {
  .group-grid {
    grid-template-columns: 1fr;
  }
}
</style>
