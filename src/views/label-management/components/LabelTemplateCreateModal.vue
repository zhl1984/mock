<script setup lang="ts">
import { computed, reactive, ref, watch, type Component } from "vue";
import {
  CloudOutlined,
  FileTextOutlined,
  InboxOutlined,
  PictureOutlined,
  RobotOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

import type { CreateLabelTemplateMockInput } from "../mock-data";
import {
  PROJECT_TYPE_CATEGORIES,
  type ProjectTypeCategoryKey,
} from "@/views/project-management/project-type-options";

defineOptions({ name: "LabelTemplateCreateModal" });

const props = defineProps<{ open: boolean }>();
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

const categories = PROJECT_TYPE_CATEGORIES.map((category) => ({
  ...category,
  options:
    category.value === "image"
      ? category.options.filter(
          (option) =>
            option.value !== "image-2d-v2" &&
            option.value !== "image-sequence-2d-v2",
        )
      : category.options,
}));
const activeCategory = computed(
  () =>
    categories.find((category) => category.value === form.category) ??
    categories[0],
);
const categoryIcons: Record<ProjectTypeCategoryKey, Component> = {
  image: PictureOutlined,
  "point-cloud": CloudOutlined,
  text: FileTextOutlined,
  "large-model": RobotOutlined,
  "audio-video": VideoCameraOutlined,
  collection: InboxOutlined,
};

function resetForm(): void {
  form.name = "";
  form.category = "image";
  form.dataType = "";
  form.description = "";
  nameError.value = "";
  dataTypeError.value = "";
}

function closeModal(): void {
  emit("update:open", false);
}

function selectCategory(category: ProjectTypeCategoryKey): void {
  form.category = category;
  form.dataType = "";
  dataTypeError.value = "";
}

function selectDataType(value: string): void {
  form.dataType = value;
  dataTypeError.value = "";
}

function submit(): void {
  nameError.value = form.name.trim()
    ? ""
    : t("labelManagement.templateCreate.validation.name");
  dataTypeError.value = form.dataType
    ? ""
    : t("labelManagement.templateCreate.validation.dataType");
  if (nameError.value || dataTypeError.value) return;

  emit("created", {
    name: form.name.trim(),
    category: form.category,
    dataType: form.dataType,
    description: form.description.trim(),
  });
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
  <a-modal
    :open="open"
    :title="t('labelManagement.templateCreate.title')"
    :width="760"
    centered
    :footer="null"
    wrap-class-name="label-template-create-modal"
    @cancel="closeModal"
  >
    <div class="label-template-create-content">
      <div class="label-template-create-field">
        <label for="label-template-name">
          {{ t("labelManagement.templateCreate.fields.name") }}
        </label>
        <a-input
          id="label-template-name"
          v-model:value="form.name"
          size="large"
          :status="nameError ? 'error' : undefined"
          :placeholder="t('labelManagement.templateCreate.placeholders.name')"
          @input="nameError = ''"
        />
        <span v-if="nameError" class="label-template-create-error">
          {{ nameError }}
        </span>
      </div>

      <div class="label-template-create-field">
        <div class="label-template-create-label">
          {{ t("labelManagement.templateCreate.fields.dataType") }}
        </div>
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
          <div class="label-template-type-grid">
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
              <component
                :is="categoryIcons[form.category]"
                class="label-template-type-icon"
              />
              <span class="label-template-type-label">{{ option.label }}</span>
              <span class="label-template-type-description">
                {{ option.description }}
              </span>
            </button>
          </div>
        </div>
        <span v-if="dataTypeError" class="label-template-create-error">
          {{ dataTypeError }}
        </span>
      </div>

      <div class="label-template-create-field">
        <label for="label-template-description">
          {{ t("labelManagement.templateCreate.fields.description") }}
        </label>
        <a-textarea
          id="label-template-description"
          v-model:value="form.description"
          :rows="4"
          :maxlength="500"
          show-count
          :placeholder="
            t('labelManagement.templateCreate.placeholders.description')
          "
        />
      </div>
    </div>

    <div class="label-template-create-actions">
      <a-button @click="closeModal">
        {{ t("common.cancel") }}
      </a-button>
      <a-button type="primary" @click="submit">
        {{ t("labelManagement.templateCreate.actions.submit") }}
      </a-button>
    </div>
  </a-modal>
</template>

<style scoped lang="less">
.label-template-create-content {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-height: min(680px, calc(100vh - 190px));
  overflow-y: auto;
  padding-right: 4px;
}

.label-template-create-field {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.label-template-create-field label,
.label-template-create-label {
  color: var(--dm-text);
  font-size: 14px;
  font-weight: 500;
}

.label-template-category-tabs {
  display: flex;
  flex: 0 0 40px;
  overflow-x: auto;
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
  bottom: -1px;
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
  height: 320px;
  min-height: 320px;
  flex-direction: column;
  overflow: hidden;
}

.label-template-type-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  grid-auto-rows: 120px;
  align-content: start;
  flex: 1 1 auto;
  gap: 16px;
  min-height: 0;
  overflow-y: auto;
  padding-top: 16px;
}

.label-template-type-card {
  position: relative;
  display: flex;
  min-width: 0;
  height: 120px;
  align-items: center;
  justify-content: center;
  padding: 16px 12px;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  color: var(--dm-text);
  background: var(--dm-bg-container);
  cursor: pointer;
}

.label-template-type-card:hover,
.label-template-type-card.is-selected {
  border-color: var(--dm-primary);
  color: var(--dm-text);
  background: var(--dm-bg-container);
  box-shadow: 0 0 0 1px rgb(22 119 255 / 12%);
}

.label-template-type-icon {
  position: absolute;
  top: 28px;
  left: 50%;
  color: var(--dm-primary);
  font-size: 22px;
  transform: translateX(-50%);
  transition: opacity 160ms ease;
}

.label-template-type-label {
  position: absolute;
  right: 12px;
  bottom: 24px;
  left: 12px;
  overflow: hidden;
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  transition: opacity 160ms ease;
  white-space: nowrap;
}

.label-template-type-description {
  position: absolute;
  inset: 14px;
  display: -webkit-box;
  overflow: hidden;
  color: var(--dm-text-2);
  font-size: 13px;
  line-height: 1.65;
  opacity: 0;
  text-align: left;
  transition: opacity 160ms ease;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
}

.label-template-type-card:hover .label-template-type-icon,
.label-template-type-card:hover .label-template-type-label {
  opacity: 0;
}

.label-template-type-card:hover .label-template-type-description {
  opacity: 1;
}

.label-template-create-error {
  color: #ff4d4f;
  font-size: 13px;
}

.label-template-create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 24px;
}

@media (width <= 640px) {
  .label-template-type-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (width <= 430px) {
  .label-template-type-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style lang="less">
.label-template-create-modal .ant-modal-body {
  padding-top: 8px;
}
</style>
