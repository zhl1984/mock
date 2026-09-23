<script setup lang="ts">
import { computed, ref } from "vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";

import type { MemberRecordDto } from "@/api/member-management";

const MAX_MEMBER_COUNT = 50;
const props = defineProps<{
  members: MemberRecordDto[];
  modelValue: number[];
}>();
const emit = defineEmits<{ "update:modelValue": [value: number[]] }>();
const { t } = useI18n();
const keyword = ref("");
const selectedIdSet = computed(() => new Set(props.modelValue));

/** 名称搜索只影响左侧候选区，不移除已经选择的成员。 */
const filteredMembers = computed(() => {
  const word = keyword.value.trim().toLowerCase();
  if (!word) return props.members;
  return props.members.filter((member) =>
    member.userName.toLowerCase().includes(word),
  );
});

/** 已选区沿用候选成员顺序，避免每次勾选导致列表顺序跳动。 */
const selectedMembers = computed(() =>
  props.members.filter((member) => selectedIdSet.value.has(member.id)),
);
const allFilteredSelected = computed(
  () =>
    filteredMembers.value.length > 0 &&
    filteredMembers.value.every((member) => selectedIdSet.value.has(member.id)),
);
const partiallyFilteredSelected = computed(
  () =>
    !allFilteredSelected.value &&
    filteredMembers.value.some((member) => selectedIdSet.value.has(member.id)),
);

/** 统一应用成员选择上限，超出时保留前 50 人并反馈限制原因。 */
function applyMemberSelection(memberIds: number[]): void {
  const nextIds = Array.from(new Set(memberIds));
  if (nextIds.length > MAX_MEMBER_COUNT) {
    message.warning(t("groupManagement.editor.validation.memberLimit"));
  }
  emit("update:modelValue", nextIds.slice(0, MAX_MEMBER_COUNT));
}

/** 切换单个成员；达到上限时保持已有成员优先。 */
function handleMemberChange(memberId: number): void {
  if (selectedIdSet.value.has(memberId)) {
    emit(
      "update:modelValue",
      props.modelValue.filter((id) => id !== memberId),
    );
    return;
  }
  applyMemberSelection([...props.modelValue, memberId]);
}

/** 选择全部可用成员，候选数超过业务上限时只取前 50 人。 */
function handleSelectAll(): void {
  applyMemberSelection(props.members.map((member) => member.id));
}

/** 切换当前搜索结果的全选状态，不影响搜索结果之外的选择。 */
function handleToggleFiltered(): void {
  const filteredIds = new Set(filteredMembers.value.map((member) => member.id));
  if (allFilteredSelected.value) {
    emit(
      "update:modelValue",
      props.modelValue.filter((id) => !filteredIds.has(id)),
    );
    return;
  }
  applyMemberSelection([
    ...props.modelValue,
    ...filteredMembers.value.map((member) => member.id),
  ]);
}

/** 清空已选成员，但保留左侧搜索条件供用户继续筛选。 */
function handleClearMembers(): void {
  emit("update:modelValue", []);
}
</script>

<template>
  <div class="group-member-selector">
    <section class="gms-panel">
      <header class="gms-header">
        <strong>
          {{
            t("groupManagement.editor.members.available", {
              count: members.length,
            })
          }}
        </strong>
        <div class="gms-actions">
          <a-button type="link" @click="handleSelectAll">
            {{ t("groupManagement.editor.members.selectAll") }}
          </a-button>
          <a-button type="link" @click="handleToggleFiltered">
            {{ t("groupManagement.editor.members.selectFiltered") }}
          </a-button>
        </div>
      </header>
      <div class="gms-toolbar">
        <a-input
          v-model:value="keyword"
          allow-clear
          :placeholder="t('groupManagement.editor.placeholders.member')"
          size="large"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-checkbox
          :checked="allFilteredSelected"
          :indeterminate="partiallyFilteredSelected"
          @change="handleToggleFiltered"
        >
          {{ t("groupManagement.editor.members.filteredMembers") }}
        </a-checkbox>
      </div>
      <div class="gms-list">
        <button
          v-for="member in filteredMembers"
          :key="member.id"
          class="gms-option"
          type="button"
          @click="handleMemberChange(member.id)"
        >
          <a-checkbox :checked="selectedIdSet.has(member.id)" />
          <span>{{ member.userName }}</span>
        </button>
        <a-empty
          v-if="filteredMembers.length === 0"
          :description="t('groupManagement.editor.members.empty')"
          :image="false"
        />
      </div>
    </section>

    <section class="gms-panel">
      <header class="gms-header">
        <strong>
          {{
            t("groupManagement.editor.members.selected", {
              count: selectedMembers.length,
            })
          }}
        </strong>
      </header>
      <div class="gms-selected-title">
        <strong>{{ t("groupManagement.editor.members.selectedTitle") }}</strong>
        <a-button type="link" @click="handleClearMembers">
          {{ t("groupManagement.editor.members.clear") }}
        </a-button>
      </div>
      <div class="gms-selected-list">
        <div
          v-for="member in selectedMembers"
          :key="member.id"
          class="gms-selected-member"
        >
          {{ member.userName }}
        </div>
        <a-empty
          v-if="selectedMembers.length === 0"
          :description="t('groupManagement.editor.members.noneSelected')"
          :image="false"
        />
      </div>
    </section>
  </div>
</template>

<style scoped lang="less">
.group-member-selector {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.gms-panel {
  min-width: 0;
  height: 500px;
  overflow: hidden;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  background: var(--dm-bg-container);
}

.gms-header,
.gms-selected-title {
  display: flex;
  min-height: 56px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 16px;
  border-bottom: 1px solid var(--dm-border-secondary);
  color: var(--dm-text-2);
}

.gms-actions {
  display: flex;
  gap: 4px;
}

.gms-actions :deep(.ant-btn),
.gms-selected-title :deep(.ant-btn) {
  padding-right: 0;
  padding-left: 8px;
}

.gms-toolbar {
  display: flex;
  min-height: 104px;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  padding: 12px 16px;
}

.gms-list,
.gms-selected-list {
  height: calc(100% - 160px);
  overflow-y: auto;
  padding: 0 16px 12px;
}

.gms-selected-title {
  margin: 16px 16px 0;
  border: 0;
  background: var(--dm-fill-4);
}

.gms-selected-list {
  height: calc(100% - 128px);
  padding-top: 0;
}

.gms-option {
  display: flex;
  width: 100%;
  min-height: 42px;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text-2);
  text-align: left;
  cursor: pointer;
}

.gms-option:hover {
  color: var(--dm-link);
}

.gms-selected-member {
  display: flex;
  min-height: 48px;
  align-items: center;
  border-bottom: 1px solid var(--dm-border-secondary);
  color: var(--dm-text-2);
}

.gms-list :deep(.ant-empty),
.gms-selected-list :deep(.ant-empty) {
  margin-top: 56px;
}

@media (width <= 900px) {
  .group-member-selector {
    grid-template-columns: 1fr;
  }

  .gms-header {
    align-items: flex-start;
    flex-direction: column;
    padding-top: 12px;
    padding-bottom: 12px;
  }
}
</style>
