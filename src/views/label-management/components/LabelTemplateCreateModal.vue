<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { message } from "ant-design-vue";
import ProjectTypeIcon from "@/components/icons/ProjectTypeIcon.vue";
import { useI18n } from "vue-i18n";

import FormShell from "@/components/Form/FormShell.vue";
import FormPageFrame from "@/components/Form/FormPageFrame.vue";
import DmAppFormHeader from "@/components/Form/FormHeader.vue";
import type { CreateLabelTemplateMockInput } from "../mock-data";
import {
  PROJECT_TYPE_CATEGORIES,
  type ProjectTypeCategoryKey,
} from "@/views/project-management/project-type-options";

defineOptions({ name: "LabelTemplateCreateModal" });

const props = defineProps<{
  open: boolean;
  page?: boolean;
  /** 页面提供实际保存操作，抛出异常时保留表单供用户重试。 */
  persist?: (input: CreateLabelTemplateMockInput) => void | Promise<void>;
}>();
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "created", value: CreateLabelTemplateMockInput): void;
}>();

const { t } = useI18n();
const form = reactive<CreateLabelTemplateMockInput>({
  name: "",
  category: "image",
  dataType: "",
  description: "",
});
const nameError = ref("");
const dataTypeError = ref("");
// 提交成功到路由离开之间，阻止连续确认产生重复模板。
const submitted = ref(false);
const saving = ref(false);

const categories = computed(() =>
  PROJECT_TYPE_CATEGORIES.map((category) => {
    if (category.value === "image") {
      return {
        ...category,
        options: category.options.filter(
          (option) =>
            option.value !== "image-2d-v2" &&
            option.value !== "image-sequence-2d-v2",
        ),
      };
    }
    if (category.value !== "point-cloud") return category;

    // BEV 车道线是本表单的数据类型，不作为其他页面的项目类型入口。
    return {
      ...category,
      options: [
        ...category.options,
        {
          value: "bev-lane-line",
          label: t("labelManagement.templateCreate.bevLaneLine.name"),
          description: t(
            "labelManagement.templateCreate.bevLaneLine.description",
          ),
        },
      ],
    };
  }),
);
const activeCategory = computed(
  () =>
    categories.value.find((category) => category.value === form.category) ??
    categories.value[0],
);

/** 重新打开时清空草稿、错误及提交保护状态。 */
function resetForm(): void {
  form.name = "";
  form.category = "image";
  form.dataType = "";
  form.description = "";
  nameError.value = "";
  dataTypeError.value = "";
  submitted.value = false;
}

/** 不保存草稿，交由当前容器关闭弹窗或返回列表。 */
function closeModal(): void {
  emit("update:open", false);
}

/** 切换分类时清除旧的具体类型选择及对应错误。 */
function selectCategory(category: ProjectTypeCategoryKey): void {
  form.category = category;
  form.dataType = "";
  dataTypeError.value = "";
}

/** 单选具体类型，保留已有选项及字段协议。 */
function selectDataType(value: string): void {
  form.dataType = value;
  dataTypeError.value = "";
}

/** 校验名称与类型，成功后提交一次并通知容器关闭。 */
async function submit(): Promise<void> {
  // 成功后的重复事件不再写入，校验失败仍允许修改并重试。
  if (submitted.value || saving.value) return;
  nameError.value = form.name.trim()
    ? ""
    : t("labelManagement.templateCreate.validation.name");
  dataTypeError.value = form.dataType
    ? ""
    : t("labelManagement.templateCreate.validation.dataType");
  // 缺少必填信息时保留草稿和错误，不关闭页面。
  if (nameError.value || dataTypeError.value) return;

  const input = {
    name: form.name.trim(),
    category: form.category,
    dataType: form.dataType,
    description: form.description.trim(),
  };
  saving.value = true;
  try {
    // 等待项目文件写入完成，再触发关闭与重复提交保护。
    await props.persist?.(input);
  } catch {
    message.error(t("common.mockSaveFailed"));
    return;
  } finally {
    saving.value = false;
  }
  submitted.value = true;
  emit("created", input);
  emit("update:open", false);
}

watch(
  () => props.open,
  (open) => {
    if (open) resetForm();
  },
);
</script>

<template>
  <component
    :is="page ? FormPageFrame : FormShell"
    :title="t('labelManagement.templateCreate.title')"
    mode="create"
    :open="open"
    :width="800"
    wrap-class-name="form-modal label-template-create-modal"
    @cancel="closeModal"
  >
    <template #title>
      <DmAppFormHeader mode="create">
        <template #title>{{
          t("labelManagement.templateCreate.title")
        }}</template>
        <template #subtitle>{{
          t("labelManagement.templateCreate.subtitle")
        }}</template>
      </DmAppFormHeader>
    </template>

    <a-form
      :model="form"
      layout="vertical"
      class="label-template-create-content"
      :class="{ 'app-form-page-form': page }"
    >
      <a-form-item
        class="label-template-create-field"
        required
        :label="t('labelManagement.templateCreate.fields.name')"
        :help="nameError || undefined"
        :validate-status="nameError ? 'error' : undefined"
        html-for="label-template-name"
      >
        <a-input
          id="label-template-name"
          v-model:value="form.name"
          aria-required="true"
          :status="nameError ? 'error' : undefined"
          :placeholder="t('labelManagement.templateCreate.placeholders.name')"
          @input="nameError = ''"
        />
      </a-form-item>

      <a-form-item
        class="label-template-create-field label-template-create-field--types"
        required
        :label="t('labelManagement.templateCreate.fields.dataType')"
        :help="dataTypeError || undefined"
        :validate-status="dataTypeError ? 'error' : undefined"
      >
        <div class="label-template-data-type-panel">
          <div
            class="label-template-category-tabs"
            role="tablist"
            :aria-label="t('labelManagement.templateCreate.fields.dataType')"
          >
            <button
              v-for="category in categories"
              :key="category.value"
              type="button"
              role="tab"
              :aria-selected="form.category === category.value"
              :class="{ 'is-active': form.category === category.value }"
              @click="selectCategory(category.value)"
            >
              {{ category.label }}
            </button>
          </div>
          <div class="label-template-type-grid is-fixed-height">
            <button
              v-for="option in activeCategory.options"
              :key="option.value"
              type="button"
              class="label-template-type-card"
              :class="{ 'is-selected': form.dataType === option.value }"
              :data-template-type="option.value"
              :title="option.description"
              @click="selectDataType(option.value)"
            >
              <span class="label-template-type-title">
                <span class="label-template-type-icon">
                  <ProjectTypeIcon :type="option.value" />
                </span>
                <span class="label-template-type-label is-wrappable">{{
                  option.label
                }}</span>
              </span>
              <span class="label-template-type-description">
                {{ option.description }}
              </span>
            </button>
          </div>
        </div>
      </a-form-item>

      <a-form-item
        class="label-template-create-field"
        :label="t('labelManagement.templateCreate.fields.description')"
        html-for="label-template-description"
      >
        <a-textarea
          id="label-template-description"
          v-model:value="form.description"
          class="app-description-textarea"
          :maxlength="500"
          :rows="1"
          :placeholder="
            t('labelManagement.templateCreate.placeholders.description')
          "
        />
      </a-form-item>
    </a-form>

    <template #footer>
      <a-button
        type="primary"
        :disabled="submitted"
        :loading="saving"
        @click="submit"
      >
        {{ t("labelManagement.templateCreate.actions.submit") }}
      </a-button>
      <a-button @click="closeModal">
        {{ t("common.cancel") }}
      </a-button>
    </template>
  </component>
</template>

<style scoped lang="less">
.label-template-create-content {
  width: 100%;
}

.label-template-create-field {
  margin-bottom: 24px;
}

.label-template-create-content.app-form-page-form {
  width: min(816px, 100%);
}

/* 类型选择是复合控件，不受普通输入框 400px 宽度限制。 */
.label-template-create-content
  .label-template-create-field--types
  :deep(.ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
}

.label-template-category-tabs {
  display: flex;
  min-height: 40px;
  flex: 0 0 auto;
  overflow-x: auto;
  overflow-y: hidden;
  border-bottom: 1px solid var(--dm-border-2);
}

.label-template-category-tabs button {
  position: relative;
  display: flex;
  height: 40px;
  min-width: 72px;
  flex: 1 0 72px;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
  border: 0;
  color: var(--dm-text-2);
  background: transparent;
  cursor: pointer;
  letter-spacing: 0;
  text-align: center;
}

.label-template-category-tabs button::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 2px;
  background: transparent;
  content: "";
}

.label-template-category-tabs button.is-active {
  color: var(--dm-primary);
}

.label-template-category-tabs button.is-active::after {
  background: var(--dm-primary);
}

.label-template-data-type-panel {
  display: flex;
  flex-direction: column;
}

.label-template-type-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: 128px;
  box-sizing: border-box;
  height: 280px;
  align-content: start;
  gap: 12px;
  width: 100%;
  overflow-y: auto;
  padding-top: 12px;
}

.label-template-type-card {
  display: flex;
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
  height: 128px;
  flex-direction: column;
  align-items: flex-start;
  padding: 18px 14px;
  border: 0;
  border-radius: 5px;
  color: #20334f;
  background: var(--dm-bg-container);
  cursor: pointer;
  box-shadow: 0 2px 10px rgb(27 49 77 / 4%);
  text-align: left;
  transition:
    background-color 0.18s ease,
    box-shadow 0.18s ease;
}

.label-template-type-card:hover,
.label-template-type-card.is-selected {
  border-color: transparent;
  color: #fff;
  background: #066bff;
  box-shadow: none;
}

.label-template-type-title {
  display: flex;
  height: 40px;
  flex-shrink: 0;
  min-width: 0;
  align-items: center;
  gap: 10px;
  color: #20334f;
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  transition: 0.18s;
}

.label-template-type-icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  border-radius: 5px;
  color: #066bff;
  background: #eaf3ff;
  font-size: 19px;
  transition: 0.18s;
}

.label-template-type-label {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  color: inherit;
  line-height: 20px;
  overflow-wrap: anywhere;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.label-template-type-description {
  display: block;
  width: 100%;
  min-height: 40px;
  flex-shrink: 0;
  margin-top: 10px;
  color: #69778c;
  font-size: 12px;
  line-height: 20px;
}

.label-template-type-card:hover .label-template-type-icon,
.label-template-type-card.is-selected .label-template-type-icon {
  color: #fff;
  background: rgb(255 255 255 / 16%);
}

.label-template-type-card:hover .label-template-type-title,
.label-template-type-card.is-selected .label-template-type-title,
.label-template-type-card:hover .label-template-type-description,
.label-template-type-card.is-selected .label-template-type-description {
  color: #fff;
}

@media (width <= 800px) {
  .label-template-type-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 430px) {
  .label-template-type-grid {
    grid-template-columns: 1fr;
  }
}
</style>
