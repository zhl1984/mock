<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import { members, type WorkGroup } from "../data";

type GroupUsage = "annotation" | "quality";
export interface AddGroupForm {
  description: string;
  memberIds: string[];
  name: string;
  usage: GroupUsage;
}

const props = withDefaults(
  defineProps<{ open: boolean; group?: WorkGroup | null }>(),
  { group: null },
);
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: AddGroupForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<AddGroupForm>({
  name: "",
  description: "",
  usage: "annotation",
  memberIds: [],
});
const isEdit = computed(() => Boolean(props.group));
const usageOptions: {
  descriptionKey: string;
  titleKey: string;
  value: GroupUsage;
}[] = [
  {
    value: "annotation",
    titleKey: "annotationTitle",
    descriptionKey: "annotationDescription",
  },
  {
    value: "quality",
    titleKey: "qualityTitle",
    descriptionKey: "qualityDescription",
  },
];
const candidateMembers = computed(() =>
  members.filter(
    (member) =>
      member.role === (form.usage === "annotation" ? "annotator" : "reviewer"),
  ),
);

/** 每次打开弹窗恢复默认的空白标注分组表单。 */
watch(
  () => [props.open, props.group] as const,
  ([open, group]) => {
    if (!open) return;
    Object.assign(
      form,
      group
        ? {
            name: group.name,
            description: group.description,
            usage: group.usage,
            memberIds: members
              .filter((member) => group.members.includes(member.name))
              .map((member) => member.id),
          }
        : { name: "", description: "", usage: "annotation", memberIds: [] },
    );
  },
  { immediate: true },
);

/** 切换用途并清除旧用途成员，避免提交角色不匹配的数据。 */
function handleUsageChange(usage: GroupUsage): void {
  form.usage = usage;
  form.memberIds = [];
}

/** 校验表单并向页面提交新分组数据。 */
async function handleSubmit(): Promise<void> {
  await formRef.value?.validate();
  emit("submit", { ...form, memberIds: [...form.memberIds] });
  emit("update:open", false);
}

/** 关闭弹窗且不保留当前输入。 */
function handleCancel(): void {
  emit("update:open", false);
}
</script>

<template>
  <a-modal
    :open="props.open"
    :title="
      isEdit
        ? t('memberManagement.groupModal.editTitle')
        : t('memberManagement.groupModal.title')
    "
    :ok-text="
      isEdit
        ? t('memberManagement.groupModal.save')
        : t('memberManagement.groupModal.confirm')
    "
    :cancel-text="t('memberManagement.groupModal.cancel')"
    width="620px"
    centered
    destroy-on-close
    class="add-group-modal"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <p class="modal-description">
      {{ t("memberManagement.groupModal.description") }}
    </p>
    <a-form ref="formRef" :model="form" layout="vertical">
      <a-form-item
        :label="t('memberManagement.groupModal.name')"
        name="name"
        :rules="[
          {
            required: true,
            message: t('memberManagement.groupModal.requiredName'),
          },
        ]"
        ><a-input
          v-model:value="form.name"
          size="large"
          :placeholder="t('memberManagement.groupModal.namePlaceholder')"
      /></a-form-item>
      <a-form-item :label="t('memberManagement.groupModal.descriptionLabel')"
        ><a-textarea
          v-model:value="form.description"
          :rows="4"
          :placeholder="
            t('memberManagement.groupModal.descriptionPlaceholder')
          "
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.groupModal.usage')"
        name="usage"
        :rules="[
          {
            required: true,
            message: t('memberManagement.groupModal.requiredUsage'),
          },
        ]"
      >
        <div class="usage-grid">
          <button
            v-for="option in usageOptions"
            :key="option.value"
            type="button"
            :class="['usage-option', { active: form.usage === option.value }]"
            @click="handleUsageChange(option.value)"
          >
            <strong>{{
              t(`memberManagement.groupModal.${option.titleKey}`)
            }}</strong
            ><span>{{
              t(`memberManagement.groupModal.${option.descriptionKey}`)
            }}</span>
          </button>
        </div>
      </a-form-item>
      <a-form-item :label="t('memberManagement.groupModal.members')"
        ><a-checkbox-group v-model:value="form.memberIds" class="member-picker"
          ><label
            v-for="member in candidateMembers"
            :key="member.id"
            class="member-option"
            ><a-checkbox :value="member.id" /><span
              ><strong>{{ member.name }}</strong
              ><em>{{
                t(`memberManagement.roles.${member.role}.name`)
              }}</em></span
            ></label
          ></a-checkbox-group
        ></a-form-item
      >
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
.modal-description {
  margin: 0 0 14px;
  color: var(--dm-text-2);
}
.usage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.usage-option {
  min-height: 72px;
  padding: 13px 16px;
  border: 1px solid var(--dm-border);
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  color: var(--dm-text-2);
  text-align: left;
  cursor: pointer;
}
.usage-option strong,
.usage-option span {
  display: block;
}
.usage-option strong {
  margin-bottom: 3px;
  color: var(--dm-text);
  font-size: 0.15rem;
}
.usage-option span {
  font-size: 0.13rem;
}
.usage-option.active {
  border-color: var(--dm-primary-border);
  background: var(--dm-primary-bg);
  box-shadow: 0 0 0 1px var(--dm-outline);
}
.usage-option.active strong,
.usage-option.active span {
  color: var(--dm-link);
}
.member-picker {
  display: grid;
  width: 100%;
  max-height: 156px;
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--dm-border);
  border-radius: 0.12rem;
  gap: 4px;
}
.member-option {
  display: flex;
  align-items: center;
  min-height: 42px;
  padding: 0 12px;
  border-radius: 0.08rem;
  cursor: pointer;
}
.member-option:hover {
  background: var(--dm-item-hover-bg);
}
.member-option > span {
  display: flex;
  gap: 8px;
  align-items: baseline;
  margin-left: 8px;
}
.member-option strong {
  color: var(--dm-link);
}
.member-option em {
  color: var(--dm-text-2);
  font-style: normal;
  font-size: 0.13rem;
}
@media (max-width: 720px) {
  .usage-grid {
    grid-template-columns: 1fr;
  }
}
</style>
