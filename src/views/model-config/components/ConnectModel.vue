<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { message, type FormInstance } from "ant-design-vue";
import {
  DeleteOutlined,
  PlusOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
import {
  getLabelTreeNodeListApi,
  type LabelTreeNode as BackendLabelTreeNode,
} from "@/api/label";
import { getAssociatedModelLabelIdsApi } from "@/api/model-config";

export interface OutputLabel {
  code: string;
  related: string;
  relatedKey?: number;
}
type LabelTreeNode = {
  children?: LabelTreeNode[];
  key: number;
  selectable?: boolean;
  disabled?: boolean;
  title: string;
};
export interface ConnectModelForm {
  apiKey: string;
  endpoint: string;
  labels: OutputLabel[];
  name: string;
  purpose: string;
  supportsIteration: boolean;
}

const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<ConnectModelForm>({
  name: "",
  purpose: "",
  endpoint: "",
  apiKey: "",
  supportsIteration: false,
  labels: [{ code: "", related: "" }],
});
const expandedLabelIndex = ref<number | null>(null);
const labelTreeData = ref<LabelTreeNode[]>([]);
const rawLabelTreeData = ref<BackendLabelTreeNode[]>([]);
const labelTreeLoading = ref(false);
const associatedLabelIds = ref<number[]>([]);

/** 将标签接口节点转换为 Ant Design 树结构，仅标签节点允许选择。 */
function mapLabelTreeNode(node: BackendLabelTreeNode): LabelTreeNode {
  return {
    children: node.children?.map(mapLabelTreeNode),
    key: node.id,
    selectable: node.nodeType === "LABEL",
    disabled:
      node.nodeType === "LABEL" &&
      (associatedLabelIds.value.includes(node.id) ||
        form.labels.some((label) => label.relatedKey === node.id)),
    title: node.nodeName,
  };
}

/** 加载关联标签树，失败时保留空树并提示接口返回信息。 */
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

/** 进入页面时加载可选标签，表单以空白草稿开始。 */
onMounted(() => {
  void loadLabelTree();
});

/** 新增一行模型输出标签配置。 */
function handleAddLabel(): void {
  form.labels.push({ code: "", related: "" });
}

/** 删除标签配置行，并始终保留至少一行输入区域。 */
function handleRemoveLabel(index: number): void {
  if (form.labels.length > 1) form.labels.splice(index, 1);
  if (expandedLabelIndex.value === index) expandedLabelIndex.value = null;
}

/** 展开或关闭当前输出标签行的关联标签树。 */
function handleToggleLabelTree(index: number): void {
  expandedLabelIndex.value = expandedLabelIndex.value === index ? null : index;
}

/** 切换当前接入模型是否开启自迭代。 */
function handleToggleIteration(): void {
  form.supportsIteration = !form.supportsIteration;
}

/** 选择叶子标签后回填标题并自动收起树面板。 */
function handleSelectLabel(
  index: number,
  _keys: (number | string)[],
  info: { node: LabelTreeNode },
): void {
  if (
    info.node.disabled ||
    info.node.children?.length ||
    info.node.selectable === false
  )
    return;
  form.labels[index].related = info.node.title;
  form.labels[index].relatedKey = info.node.key;
  labelTreeData.value = rawLabelTreeData.value.map(mapLabelTreeNode);
  expandedLabelIndex.value = null;
}

/** 校验通过后返回表单副本，供页面提交接入请求。 */
async function submit(): Promise<ConnectModelForm> {
  await formRef.value?.validate();
  return {
    ...form,
    labels: form.labels.map((label) => ({ ...label })),
  };
}

defineExpose({ submit });
</script>

<template>
  <div class="connect-model-form">
    <a-form
      ref="formRef"
      :model="form"
      layout="vertical"
      class="connect-form"
      size="middle"
    >
      <a-form-item
        :label="t('modelConfig.connectModal.name')"
        name="name"
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredName'),
          },
        ]"
        class="form-half"
        ><a-input
          v-model:value="form.name"
          size="middle"
          :placeholder="t('modelConfig.connectModal.namePlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.protocol')"
        class="form-half"
        ><a-select
          size="middle"
          disabled
          :value="t('modelConfig.connectModal.protocolValue')"
          :options="[
            {
              label: t('modelConfig.connectModal.protocolValue'),
              value: 'HTTP JSON',
            },
          ]"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.purpose')"
        class="form-full"
        ><a-textarea
          v-model:value="form.purpose"
          :rows="3"
          :placeholder="t('modelConfig.connectModal.purposePlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.endpoint')"
        name="endpoint"
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredEndpoint'),
          },
        ]"
        class="form-full"
        ><a-input
          v-model:value="form.endpoint"
          size="middle"
          :placeholder="t('modelConfig.connectModal.endpointPlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="form-full"
        ><a-input-password
          v-model:value="form.apiKey"
          size="middle"
          :placeholder="t('modelConfig.connectModal.apiKeyPlaceholder')"
          autocomplete="new-password"
      /></a-form-item>
      <div class="iteration-grid form-full">
        <div class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.supportsIteration") }}</strong
          ><span class="iteration-status">{{
            t("modelConfig.connectModal.support")
          }}</span>
        </div>
        <div class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.enableIteration") }}</strong
          ><a-switch
            :checked="form.supportsIteration"
            @change="handleToggleIteration"
          />
        </div>
      </div>
      <div class="labels-section form-full">
        <div class="labels-heading">
          <div>
            <strong>{{ t("modelConfig.connectModal.outputLabels") }}</strong
            ><span>{{
              t("modelConfig.connectModal.outputLabelsDescription")
            }}</span>
          </div>
          <a-button @click="handleAddLabel"
            ><template #icon><PlusOutlined /></template
            >{{ t("modelConfig.connectModal.addLabel") }}</a-button
          >
        </div>
        <div
          v-for="(label, index) in form.labels"
          :key="index"
          class="label-entry"
        >
          <div class="label-row">
            <a-input
              v-model:value="label.code"
              size="middle"
              :placeholder="t('modelConfig.connectModal.labelCode')"
            /><a-input
              v-model:value="label.related"
              size="middle"
              readonly
              :placeholder="t('modelConfig.connectModal.relatedLabel')"
            /><a-button
              aria-label="关联标签"
              @click="handleToggleLabelTree(index)"
              ><RightOutlined
                :class="{ expanded: expandedLabelIndex === index }" /></a-button
            ><a-button
              danger
              aria-label="删除标签"
              @click="handleRemoveLabel(index)"
              ><DeleteOutlined
            /></a-button>
          </div>
          <div v-if="expandedLabelIndex === index" class="label-tree-panel">
            <div class="label-tree-heading">
              <div>
                <strong>{{ t("modelConfig.connectModal.selectLabel") }}</strong
                ><span>{{
                  t("modelConfig.connectModal.selectLabelDescription")
                }}</span>
              </div>
              <a-tag v-if="label.related" color="blue">{{
                label.related
              }}</a-tag>
            </div>
            <a-spin :spinning="labelTreeLoading">
              <a-tree
                :tree-data="labelTreeData"
                default-expand-all
                block-node
                :selected-keys="label.relatedKey ? [label.relatedKey] : []"
                @select="
                  (keys, info) =>
                    handleSelectLabel(
                      index,
                      keys,
                      info as { node: LabelTreeNode },
                    )
                "
              />
            </a-spin>
          </div>
        </div>
      </div>
    </a-form>
  </div>
</template>

<style scoped lang="less">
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
.connect-form {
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
.iteration-option :deep(.ant-switch) {
  width: 52px;
  min-width: 52px;
  height: 22px;
  margin-top: 2px;
  padding: 0;
  background: #b8bec8;
}
.iteration-option :deep(.ant-switch-handle) {
  top: 2px;
  inset-inline-start: 2px;
  width: 18px;
  height: 18px;
}
.iteration-option :deep(.ant-switch-handle::before) {
  border-radius: 50%;
}
.iteration-option :deep(.ant-switch-checked) {
  background: var(--dm-link);
}
.iteration-option :deep(.ant-switch-checked .ant-switch-handle) {
  inset-inline-start: calc(100% - 20px);
}
.iteration-grid strong,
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
.labels-heading span {
  color: var(--dm-text-2);
  font-size: 0.12rem;
}
.label-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px 36px;
  gap: 8px;
  align-items: center;
}
.label-entry + .label-entry {
  margin-top: 8px;
}
.label-row .ant-btn {
  height: 40px;
  padding: 0;
}
.label-row .ant-btn:not(:last-child) {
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
  border-radius: 0.1rem;
  background: var(--dm-fill-4);
}
.label-tree-heading {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 10px;
}
.label-tree-heading > div {
  display: grid;
  gap: 4px;
}
.label-tree-heading span {
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.label-tree-heading .ant-tag {
  margin: 0;
}
.label-tree-panel :deep(.ant-tree) {
  max-height: 260px;
  overflow-y: auto;
  background: transparent;
}
.label-tree-panel :deep(.ant-tree-node-content-wrapper) {
  min-height: 34px;
  line-height: 34px;
}
.label-tree-panel :deep(.ant-tree-node-selected) {
  background: var(--dm-primary-bg) !important;
  color: var(--dm-link);
}
@media (max-width: 720px) {
  .connect-form {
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
