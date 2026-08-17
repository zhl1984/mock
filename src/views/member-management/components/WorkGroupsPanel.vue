<script setup lang="ts">
import { DeleteOutlined, EditOutlined } from "@ant-design/icons-vue";
import { Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { workGroups, type WorkGroup } from "../data";
import { ref } from "vue";
import AddGroupModal from "./AddGroupModal.vue";

const { t } = useI18n();
const editingGroup = ref<WorkGroup | null>(null);
const modalOpen = ref(false);

/** 打开编辑弹窗并将当前分组传入表单。 */
function handleEdit(group: WorkGroup): void {
  editingGroup.value = group;
  modalOpen.value = true;
}

/** 接收编辑提交事件；接口接入前仅关闭弹窗。 */
function handleSubmit(): void {
  modalOpen.value = false;
  editingGroup.value = null;
}

/** 删除前展示不可逆影响说明，接口接入前确认操作仅关闭提示框。 */
function handleDelete(group: WorkGroup): void {
  Modal.confirm({
    title: t("memberManagement.groupDeleteConfirm.title"),
    content: t("memberManagement.groupDeleteConfirm.content", {
      name: group.name,
    }),
    okText: t("memberManagement.groupDeleteConfirm.confirm"),
    cancelText: t("memberManagement.groupDeleteConfirm.cancel"),
    okButtonProps: { danger: true },
    centered: true,
  });
}
</script>

<template>
  <a-card :bordered="false" class="group-list-card"
    ><div class="group-list-heading">
      <h2>{{ t("memberManagement.groupListTitle") }}</h2>
      <p>{{ t("memberManagement.groupListDescription") }}</p>
    </div>
    <div class="group-grid">
      <a-card
        v-for="group in workGroups"
        :key="group.name"
        :bordered="false"
        class="group-item"
        ><div class="group-item-head">
          <div class="group-item-title">
            <div class="group-name-row">
              <strong>{{ group.name }}</strong
              ><a-tag class="group-usage">{{
                t(`memberManagement.groupUsage.${group.usage}`)
              }}</a-tag
              ><a-tag :class="['group-status', group.status]">{{
                t(`memberManagement.groupStatus.${group.status}`)
              }}</a-tag>
            </div>
            <span>{{ group.description }}</span>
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
    </div></a-card
  >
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
  padding: 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.group-list-heading h2 {
  margin: 0;
  font-size: 0.16rem;
}
.group-list-heading p {
  margin: 5px 0 0;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.group-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding: 16px 20px 18px;
}
.group-item {
  border: 1px solid var(--dm-border-2);
  border-radius: 0.1rem;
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
  gap: 18px;
  min-height: 172px;
  padding: 18px 20px 16px;
}
.group-item-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}
.group-item-title {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.group-name-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.group-name-row strong {
  font-size: 0.16rem;
}
.group-item-title > span {
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.group-name-row .ant-tag {
  margin: 0;
  border: 0;
  height: 22px;
  line-height: 22px;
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
  width: 26px;
  height: 26px;
  padding: 0;
  color: var(--dm-text-3);
}
.group-item-foot {
  display: grid;
  gap: 10px;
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
  border: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
  color: var(--dm-text-2);
}
@media (max-width: 720px) {
  .group-grid {
    grid-template-columns: 1fr;
  }
}
</style>
