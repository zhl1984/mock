<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import {
  CheckOutlined,
  DeleteOutlined,
  PlusOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";

interface OutputLabel {
  code: string;
  related: string;
  relatedKey?: string;
}
type LabelTreeNode = {
  children?: LabelTreeNode[];
  key: string;
  selectable?: boolean;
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

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: ConnectModelForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<ConnectModelForm>({
  name: "",
  purpose: "",
  endpoint: "",
  apiKey: "",
  supportsIteration: false,
  labels: [{ code: "", related: "", relatedKey: "" }],
});
const expandedLabelIndex = ref<number | null>(null);
const modalBodyStyle = {
  maxHeight: "calc(100vh - 220px)",
  overflowY: "auto",
  paddingRight: "8px",
} as const;
const labelTreeData: LabelTreeNode[] = [
  {
    key: "thyroid-system",
    title: "甲状腺超声精细标注标签体系",
    selectable: false,
    children: [
      {
        key: "anatomy",
        title: "解剖结构",
        selectable: false,
        children: [
          { key: "thyroid_left", title: "甲状腺左叶" },
          { key: "thyroid_right", title: "甲状腺右叶" },
          { key: "isthmus", title: "峡部" },
        ],
      },
      {
        key: "lesion",
        title: "病灶",
        selectable: false,
        children: [
          { key: "thyroid_nodule", title: "甲状腺结节" },
          { key: "lymph_node", title: "可疑淋巴结" },
        ],
      },
    ],
  },
];

/** 每次打开弹窗重置为一行空标签，避免残留上次编辑内容。 */
function handleOpenChange(open: boolean): void {
  if (open)
    Object.assign(form, {
      name: "",
      purpose: "",
      endpoint: "",
      apiKey: "",
      supportsIteration: false,
      labels: [{ code: "", related: "", relatedKey: "" }],
    });
  expandedLabelIndex.value = null;
}

watch(() => props.open, handleOpenChange);

/** 新增一行模型输出标签配置。 */
function handleAddLabel(): void {
  form.labels.push({ code: "", related: "", relatedKey: "" });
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
  if (info.node.children?.length || info.node.selectable === false) return;
  form.labels[index].related = info.node.title;
  form.labels[index].relatedKey = info.node.key;
  expandedLabelIndex.value = null;
}

/** 校验模型接入表单并发出提交事件。 */
async function handleSubmit(): Promise<void> {
  await formRef.value?.validate();
  emit("submit", {
    ...form,
    labels: form.labels.map((label) => ({ ...label })),
  });
  emit("update:open", false);
}
function handleCancel(): void {
  emit("update:open", false);
}
</script>

<template>
  <a-modal
    :open="props.open"
    :title="t('modelConfig.connectModal.title')"
    :ok-text="t('modelConfig.connectModal.submit')"
    :cancel-text="t('modelConfig.connectModal.cancel')"
    width="800px"
    centered
    destroy-on-close
    class="connect-model-modal"
    :body-style="modalBodyStyle"
    @update:open="handleOpenChange"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <p class="modal-description">
      {{ t("modelConfig.connectModal.description") }}
    </p>
    <a-form ref="formRef" :model="form" layout="vertical" class="connect-form">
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
          size="large"
          :placeholder="t('modelConfig.connectModal.namePlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.protocol')"
        class="form-half"
        ><a-select
          size="large"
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
          size="large"
          :placeholder="t('modelConfig.connectModal.endpointPlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="form-full"
        ><a-input-password
          v-model:value="form.apiKey"
          size="large"
          :placeholder="t('modelConfig.connectModal.apiKeyPlaceholder')"
          autocomplete="new-password"
      /></a-form-item>
      <div class="iteration-grid form-full">
        <div class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.supportsIteration") }}</strong
          ><a-button size="large" disabled>{{
            t("modelConfig.connectModal.support")
          }}</a-button>
        </div>
        <div class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.enableIteration") }}</strong
          ><a-button
            :type="form.supportsIteration ? 'primary' : 'default'"
            size="large"
            :ghost="form.supportsIteration"
            @click="handleToggleIteration"
            >{{
              form.supportsIteration
                ? t("modelConfig.connectModal.enable")
                : t("modelConfig.connectModal.close")
            }}</a-button
          >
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
              size="large"
              :placeholder="t('modelConfig.connectModal.labelCode')"
            /><a-input
              v-model:value="label.related"
              size="large"
              :placeholder="t('modelConfig.connectModal.relatedLabel')"
            /><a-button
              aria-label="关联标签"
              @click="handleToggleLabelTree(index)"
              ><RightOutlined
                :class="{ expanded: expandedLabelIndex === index }" /></a-button
            ><a-button type="text" aria-label="确认标签"
              ><CheckOutlined /></a-button
            ><a-button
              type="text"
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
          </div>
        </div>
      </div>
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
:deep(.ant-modal-body) {
  max-height: calc(100vh - 220px);
  overflow-y: auto;
  padding-right: 8px;
}

.modal-description {
  margin: 0 0 14px;
  color: var(--dm-text-2);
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
  width: 1.12rem;
}
.iteration-option .ant-btn {
  width: 100%;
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
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px 36px 36px;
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
    grid-template-columns: 1fr 1fr 32px 32px 32px;
  }
}
</style>
