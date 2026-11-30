<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message, type FormInstance, type TreeProps } from "ant-design-vue";
import { Modal as ModalView } from "ant-design-vue/es";
import FormPageFrame from "@/components/Form/FormPageFrame.vue";
import {
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
import type { ModelRecord } from "@/views/model-config/types";
import {
  getLabelTreeNodeListApi,
  type LabelTreeNode as BackendLabelTreeNode,
} from "@/api/label";
import { getAssociatedModelLabelIdsApi } from "@/api/model-config";
import ModelDesignerCards from "./ModelDesignerCards.vue";

type LabelTreeNode = {
  children?: LabelTreeNode[];
  disabled?: boolean;
  key: number;
  selectable?: boolean;
  title: string;
};
type LabelTreeSelectInfo = Parameters<NonNullable<TreeProps["onSelect"]>>[1];

export interface EditOutputLabel {
  code: string;
  locked: boolean;
  platformLabelId?: number;
  related: string;
}

export interface EditModelForm {
  apiKey: string;
  designers: string[];
  endpoint: string;
  labels: EditOutputLabel[];
  name: string;
  purpose: string;
  supportsIteration: boolean;
}

const props = defineProps<{
  model: ModelRecord | null;
  open: boolean;
  page?: boolean;
  submitting?: boolean;
  readonly?: boolean;
  searchService?: boolean;
  localReplay?: boolean;
  searchModelName?: string;
  searchDetails?: Pick<EditModelForm, "designers" | "purpose">;
  confirmDisabled?: boolean;
}>();
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: EditModelForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<EditModelForm>({
  apiKey: "",
  designers: [],
  endpoint: "",
  labels: [],
  name: "",
  purpose: "",
  supportsIteration: false,
});
const modalBodyStyle = {
  maxHeight: "calc(100vh - 220px)",
  overflowY: "auto",
  paddingRight: "8px",
} as const;
const expandedLabelIndex = ref<number | null>(null);
const labelTreeData = ref<LabelTreeNode[]>([]);
const rawLabelTreeData = ref<BackendLabelTreeNode[]>([]);
const labelTreeLoading = ref(false);
const associatedLabelIds = ref<number[]>([]);
const modalTitle = computed(() =>
  props.readonly
    ? t("modelConfig.editModal.viewTitle")
    : t("modelConfig.editModal.title"),
);
const modalDescription = computed(() =>
  props.page
    ? t(
        props.readonly
          ? "modelConfig.editModal.viewPageDescription"
          : "modelConfig.editModal.pageDescription",
      )
    : t(
        props.readonly
          ? "modelConfig.editModal.viewDescription"
          : "modelConfig.editModal.description",
      ),
);

function mapLabelTreeNode(node: BackendLabelTreeNode): LabelTreeNode {
  return {
    children: node.children?.map(mapLabelTreeNode),
    disabled:
      node.nodeType === "LABEL" &&
      (associatedLabelIds.value.includes(node.id) ||
        form.labels.some((label) => label.platformLabelId === node.id)),
    key: node.id,
    selectable: node.nodeType === "LABEL",
    title: node.nodeName,
  };
}

async function loadLabelTree(): Promise<void> {
  labelTreeLoading.value = true;
  try {
    const [response, usedLabelIds] = await Promise.all([
      getLabelTreeNodeListApi(),
      getAssociatedModelLabelIdsApi(),
    ]);
    associatedLabelIds.value = Array.isArray(usedLabelIds) ? usedLabelIds : [];
    rawLabelTreeData.value = response ?? [];
    labelTreeData.value = rawLabelTreeData.value.map(mapLabelTreeNode);
  } catch (error: unknown) {
    labelTreeData.value = [];
    const errorMessage = error instanceof Error ? error.message : "";
    message.error(errorMessage || t("modelConfig.feedback.labelTreeFailed"));
  } finally {
    labelTreeLoading.value = false;
  }
}

/** 打开表单时回填当前模型；检索服务只回填已保存的非敏感信息。 */
function handleOpenChange(open: boolean): void {
  if (open && props.searchDetails) {
    form.designers = [...props.searchDetails.designers];
    form.purpose = props.searchDetails.purpose;
  }
  if (open && props.model) {
    Object.assign(form, {
      apiKey: props.model.apiKey,
      designers: [],
      endpoint: props.model.endpoint,
      labels: props.model.labels.map((label) => ({
        code: label.outputLabelName,
        locked: true,
        platformLabelId: label.platformLabelId,
        related: label.platformLabelName,
      })),
      name: props.model.name,
      purpose: props.model.description,
      supportsIteration: props.model.selfIterationEnabled,
    });
    expandedLabelIndex.value = null;
    if (!props.page) void loadLabelTree();
  }
}

watch(() => props.open, handleOpenChange, { immediate: true });

/** 新增一行允许填写编码的模型输出标签。 */
function handleAddLabel(): void {
  if (props.readonly) return;
  form.labels.push({ code: "", locked: false, related: "" });
}

/** 删除当前模型输出标签行。 */
function handleRemoveLabel(index: number): void {
  if (props.readonly || form.labels[index]?.locked) return;
  form.labels.splice(index, 1);
}

/** 切换编辑模型的自迭代开启状态。 */
function handleToggleIteration(): void {
  if (props.readonly) return;
  form.supportsIteration = !form.supportsIteration;
}

/** 更新编辑模型关联的设计器；查看模式保持只读。 */
function handleDesignersChange(value: string[]): void {
  if (props.readonly) return;
  form.designers = value;
  formRef.value?.clearValidate?.("designers");
}

function handleToggleLabelTree(index: number): void {
  if (props.readonly || form.labels[index]?.locked) return;
  expandedLabelIndex.value = expandedLabelIndex.value === index ? null : index;
}

/** 选择叶子标签后回填标题与平台标签 ID，并自动收起树面板。 */
function handleSelectLabel(
  index: number,
  _keys: (number | string)[],
  info: LabelTreeSelectInfo,
): void {
  const { node } = info;
  // 禁用节点、非叶子节点或不可选分类节点不允许绑定为输出标签。
  if (node.disabled || node.children?.length || node.selectable === false) {
    return;
  }
  // 在脚本层收窄树节点标题与数字主键类型，避免模板内使用类型断言。
  if (typeof node.title !== "string" || typeof node.key !== "number") {
    return;
  }
  form.labels[index].related = node.title;
  form.labels[index].platformLabelId = node.key;
  labelTreeData.value = rawLabelTreeData.value.map(mapLabelTreeNode);
  expandedLabelIndex.value = null;
}

/** 提交表单副本，避免父组件持有可被继续修改的响应式对象。 */
async function handleSubmit(): Promise<void> {
  if (props.readonly || props.submitting || props.confirmDisabled) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  emit("submit", {
    ...form,
    labels: form.labels.map((label) => ({ ...label })),
  });
}

/** 关闭弹窗且不提交本次修改。 */
function handleCancel(): void {
  if (props.submitting) return;
  emit("update:open", false);
}
</script>

<template>
  <component
    :is="page ? FormPageFrame : ModalView"
    :mode="props.readonly ? 'read' : 'update'"
    :title="modalTitle"
    :subtitle="modalDescription"
    :hide-actions="props.readonly && page"
    :open="props.open"
    :confirm-loading="props.submitting"
    :body-style="modalBodyStyle"
    width="800px"
    centered
    destroy-on-close
    @update:open="handleOpenChange"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <template #title>
      <div class="modal-heading">
        <span class="modal-heading__icon"><EditOutlined /></span>
        <div class="modal-heading__copy">
          <div class="modal-heading__title">
            {{ modalTitle }}
          </div>
          <div class="modal-heading__description">
            {{ modalDescription }}
          </div>
        </div>
      </div>
    </template>
    <a-form
      ref="formRef"
      :model="form"
      layout="vertical"
      class="edit-form"
      :class="{ 'app-form-page-form': page }"
    >
      <a-form-item
        v-if="!props.searchService"
        :label="t('modelConfig.connectModal.name')"
        name="name"
        class="form-half"
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredName'),
          },
        ]"
      >
        <a-input
          v-model:value="form.name"
          size="large"
          :disabled="props.readonly"
          :placeholder="t('modelConfig.connectModal.namePlaceholder')"
        />
      </a-form-item>
      <a-form-item
        v-else-if="!props.readonly"
        :label="t('modelConfig.connectModal.name')"
        class="form-half"
      >
        <a-input :value="props.searchModelName" size="large" disabled />
      </a-form-item>
      <a-form-item
        v-if="!page"
        :label="t('modelConfig.connectModal.protocol')"
        class="form-half"
        required
      >
        <a-select
          size="large"
          disabled
          :value="t('modelConfig.connectModal.protocolValue')"
          :options="[
            {
              label: t('modelConfig.connectModal.protocolValue'),
              value: 'HTTP JSON',
            },
          ]"
        />
      </a-form-item>
      <a-form-item
        v-if="!page"
        :label="t('modelConfig.connectModal.purpose')"
        class="form-full"
      >
        <a-textarea
          v-model:value="form.purpose"
          class="app-description-textarea"
          :rows="1"
          :disabled="props.readonly"
        />
      </a-form-item>
      <div v-if="$slots.endpoint" class="form-full">
        <slot name="endpoint" />
      </div>
      <a-form-item
        v-else
        :label="t('modelConfig.connectModal.endpoint')"
        name="endpoint"
        class="form-full page-wide-field"
        :rules="[
          {
            required: !props.searchService && !props.localReplay,
            message: t('modelConfig.connectModal.requiredEndpoint'),
          },
        ]"
      >
        <a-input
          v-model:value="form.endpoint"
          size="large"
          :disabled="props.readonly"
          :placeholder="t('modelConfig.connectModal.endpointPlaceholder')"
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="form-full page-wide-field"
      >
        <a-input-password
          v-model:value="form.apiKey"
          size="large"
          :disabled="props.readonly || props.searchService || props.localReplay"
          :placeholder="t('modelConfig.connectModal.apiKeyPlaceholder')"
          autocomplete="new-password"
        />
      </a-form-item>

      <a-form-item
        v-if="page"
        :label="t('modelConfig.connectModal.designers')"
        name="designers"
        :required="!props.searchService && !props.localReplay"
        :rules="
          props.searchService || props.localReplay
            ? []
            : [
                {
                  required: true,
                  type: 'array',
                  min: 1,
                  message: t('modelConfig.connectModal.requiredDesigners'),
                },
              ]
        "
        class="form-full designer-form-item"
      >
        <ModelDesignerCards
          :model-value="form.designers"
          :disabled="props.readonly || props.submitting"
          @update:model-value="handleDesignersChange"
        />
      </a-form-item>
      <div
        class="iteration-grid form-full"
        :class="{ 'iteration-grid--page': page }"
      >
        <div v-if="!page" class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.supportsIteration") }}</strong>
          <span class="iteration-status">
            {{ t("modelConfig.connectModal.support") }}
          </span>
        </div>
        <div class="iteration-option">
          <strong>{{
            t(
              page
                ? "modelConfig.connectModal.modelIteration"
                : "modelConfig.connectModal.enableIteration",
            )
          }}</strong>
          <a-switch
            :checked="form.supportsIteration"
            :disabled="props.readonly || props.searchService"
            @change="handleToggleIteration"
          />
        </div>
      </div>

      <a-form-item
        v-if="page"
        :label="t('modelConfig.connectModal.pagePurpose')"
        class="form-full"
      >
        <a-textarea
          v-model:value="form.purpose"
          class="app-description-textarea"
          :rows="1"
          :disabled="props.readonly || props.submitting"
        />
      </a-form-item>

      <div v-if="$slots.serviceOptions" class="form-full">
        <slot name="serviceOptions" />
      </div>

      <div v-if="!page" class="labels-section form-full">
        <div class="labels-heading">
          <div>
            <strong>{{ t("modelConfig.connectModal.outputLabels") }}</strong>
            <span>{{
              t("modelConfig.connectModal.outputLabelsDescription")
            }}</span>
          </div>
          <a-button :disabled="props.readonly" @click="handleAddLabel">
            <template #icon><PlusOutlined /></template>
            {{ t("modelConfig.connectModal.addLabel") }}
          </a-button>
        </div>

        <div
          v-for="(label, index) in form.labels"
          :key="index"
          class="label-entry"
        >
          <div class="label-row">
            <a-input
              v-model:value="label.code"
              size="large"
              :disabled="props.readonly || label.locked"
              :placeholder="t('modelConfig.connectModal.labelCode')"
            />
            <a-input
              v-model:value="label.related"
              size="large"
              :disabled="props.readonly || label.locked"
              readonly
              :placeholder="t('modelConfig.connectModal.relatedLabel')"
            />
            <a-button
              :aria-label="t('modelConfig.connectModal.relatedLabel')"
              :disabled="props.readonly || label.locked"
              @click="handleToggleLabelTree(index)"
            >
              <RightOutlined
                :class="{ expanded: expandedLabelIndex === index }"
              />
            </a-button>
            <a-button
              type="text"
              danger
              :aria-label="t('modelConfig.connectModal.deleteLabel')"
              :disabled="props.readonly || label.locked"
              @click="handleRemoveLabel(index)"
            >
              <DeleteOutlined />
            </a-button>
          </div>
          <div
            v-if="expandedLabelIndex === index && !props.readonly"
            class="label-tree-panel"
          >
            <a-spin :spinning="labelTreeLoading">
              <a-tree
                :tree-data="labelTreeData"
                default-expand-all
                block-node
                :selected-keys="
                  label.platformLabelId ? [label.platformLabelId] : []
                "
                @select="(keys, info) => handleSelectLabel(index, keys, info)"
              />
            </a-spin>
          </div>
        </div>
      </div>
    </a-form>
    <template #footer>
      <a-button v-if="!page" size="large" @click="handleCancel">{{
        t(page ? "common.cancel" : "modelConfig.connectModal.cancel")
      }}</a-button>
      <a-button
        v-if="!page && !props.readonly"
        type="primary"
        size="large"
        :loading="props.submitting"
        :disabled="props.submitting"
        @click="handleSubmit"
        >{{ t("modelConfig.editModal.save") }}</a-button
      >
      <a-button
        v-if="page && !props.readonly"
        type="primary"
        size="large"
        :loading="props.submitting"
        :disabled="props.submitting || props.confirmDisabled"
        @click="handleSubmit"
        >{{ t("common.confirmAction") }}</a-button
      >
      <a-button
        v-if="page"
        size="large"
        :disabled="props.submitting"
        @click="handleCancel"
        >{{ t("common.cancel") }}</a-button
      >
    </template>
  </component>
</template>

<style scoped lang="less">
:deep(.ant-modal-header) {
  padding: 22px 24px 16px;
}
:deep(.ant-modal-content) {
  overflow: hidden;
  border-radius: 12px;
}
:deep(.ant-modal-body) {
  max-height: calc(100vh - 220px);
  overflow-y: auto;
  padding: 0 24px 20px;
}
:deep(.ant-modal-footer) {
  padding: 14px 24px 20px;
}
:deep(.ant-form-item-label) {
  padding: 0 0 7px;
}
:deep(.ant-form-item-label > label) {
  height: auto;
  color: var(--dm-text);
  font-size: 14px;
  line-height: 22px;
  font-weight: 600;
}
:deep(.ant-form-item-required::before) {
  color: var(--dm-error) !important;
  font-size: 14px;
}
.modal-heading {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.modal-heading__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 8px;
  color: var(--dm-link);
  background: var(--dm-primary-bg);
  font-size: 18px;
  flex: 0 0 auto;
}
.modal-heading__copy {
  min-width: 0;
}
.modal-heading__title {
  color: var(--dm-text);
  font-size: 18px;
  line-height: 24px;
  font-weight: 600;
}
.modal-heading__description {
  margin-top: 4px;
  color: var(--dm-text-2);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
}
.edit-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
.form-half,
.form-full {
  min-width: 0;
}
.form-full {
  grid-column: 1 / -1;
}
.edit-form.app-form-page-form .form-half {
  width: 100%;
  max-width: 400px;
}
.edit-form.app-form-page-form {
  width: min(816px, 100%);
  grid-template-columns: repeat(2, minmax(0, 400px));
}
.edit-form.app-form-page-form
  .page-wide-field
  :deep(.ant-form-item-control-input-content) {
  width: 100%;
  max-width: 816px;
}
.edit-form.app-form-page-form
  .designer-form-item
  :deep(.ant-form-item-control-input-content) {
  width: 100%;
  max-width: 816px;
}
.iteration-grid {
  display: flex;
  gap: 16px;
  margin: 2px 0 18px;
}
.iteration-option {
  display: grid;
  gap: 8px;
  align-content: start;
  width: 180px;
}
.iteration-option .ant-btn {
  width: 100%;
}
.iteration-status {
  color: var(--dm-text-2);
  line-height: 22px;
}
.iteration-grid:not(.iteration-grid--page)
  .iteration-option
  :deep(.ant-switch) {
  width: 52px;
  min-width: 52px;
  height: 22px;
  margin-top: 2px;
  padding: 0;
  background: #b8bec8;
}
.iteration-grid:not(.iteration-grid--page)
  .iteration-option
  :deep(.ant-switch-handle) {
  top: 2px;
  inset-inline-start: 2px;
  width: 18px;
  height: 18px;
}
.iteration-grid:not(.iteration-grid--page)
  .iteration-option
  :deep(.ant-switch-handle::before) {
  border-radius: 50%;
}
.iteration-grid:not(.iteration-grid--page)
  .iteration-option
  :deep(.ant-switch-checked) {
  background: var(--dm-link);
}
.iteration-grid:not(.iteration-grid--page)
  .iteration-option
  :deep(.ant-switch-checked .ant-switch-handle) {
  inset-inline-start: calc(100% - 20px);
}
.iteration-grid--page {
  display: block;
  width: min(400px, 100%);
}
.iteration-grid--page .iteration-option {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0;
}
.iteration-grid--page .iteration-option :deep(.ant-switch) {
  justify-self: end;
}
.iteration-grid--page .iteration-option strong {
  color: #1f1f1f;
}
.iteration-option strong,
.labels-heading strong {
  color: var(--dm-text);
}
.labels-heading {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 12px;
}
.labels-heading > div {
  display: grid;
  gap: 5px;
}
.labels-heading span,
.label-tree-heading span {
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.label-entry + .label-entry {
  margin-top: 8px;
}
.label-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px 36px;
  gap: 8px;
  align-items: center;
}
.label-row .ant-btn {
  height: 40px;
  padding: 0;
}
.label-row .ant-btn:not(:last-child):not(:disabled) {
  border: 1px solid var(--dm-primary-border);
  color: var(--dm-link);
}
.label-row .ant-btn-dangerous {
  border-color: var(--dm-error-border);
  color: var(--dm-error);
}
.label-row .anticon.expanded {
  transform: rotate(90deg);
}
.label-tree-panel {
  margin-top: 8px;
  padding: 14px 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-fill-4);
}
.label-tree-panel :deep(.ant-tree) {
  max-height: 260px;
  overflow-y: auto;
  background: transparent;
}
@media (max-width: 720px) {
  .edit-form,
  .edit-form.app-form-page-form {
    grid-template-columns: 1fr;
  }
  .form-full {
    grid-column: auto;
  }
  .iteration-grid {
    flex-wrap: wrap;
  }
  .label-row {
    grid-template-columns: 1fr 1fr 32px 32px;
  }
}
</style>
