<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { Modal } from "ant-design-vue";
import type { FormInstance, RuleObject } from "ant-design-vue";
import { DeleteOutlined } from "@ant-design/icons-vue";

import {
  QUALITY_PLAN_SCOPE_OPTIONS,
  QUALITY_EXECUTION_MODE_OPTIONS,
  QUALITY_ASSIGNMENT_MODE_OPTIONS,
  type QualityPlan,
  type QualityPlanInput,
  type QualityPlanLevel,
} from "@/api/quality-plan";
import utils from "@/utils";

type QualityPlanFormMode = "create" | "view" | "edit";

type Props = {
  mode: QualityPlanFormMode;
  plan: QualityPlan | null;
  detailLoading: boolean;
  submitting: boolean;
};

const props = defineProps<Props>();

const emit = defineEmits<{
  (event: "cancel"): void;
  (event: "submit", value: QualityPlanInput): void;
}>();

const { t } = useI18n();
const formRef = ref<FormInstance>();
const scrollRef = ref<HTMLElement>();
// 从异步校验开始加锁，防止连续点击在父组件提交态更新前重复提交。
const validating = ref(false);
let draftLevelSequence = 0;
let formVersion = 0;
const formModel = ref<QualityPlanInput>(createDefaultFormModel());

/** 查看模式仅展示字段和关闭按钮；加载、校验、保存期间冻结表单。 */
const isReadonly = computed(() => props.mode === "view");
const busy = computed(() => validating.value || props.submitting);
const formDisabled = computed(
  () => isReadonly.value || props.detailLoading || busy.value,
);
/** 保留原有新建、修改按钮文案，不为承载方式变化新增业务操作。 */
const submitText = computed(() =>
  props.mode === "edit"
    ? t("qualityPlan.actions.save")
    : t("qualityPlan.actions.createSubmit"),
);

/** 创建表单默认层级；首级使用初检，追加层级使用当前顺序名称。 */
function createDefaultLevel(
  name = t("qualityPlan.level.defaultName"),
): QualityPlanLevel {
  draftLevelSequence += 1;

  return {
    draftKey: `quality-plan-draft-level-${Date.now()}-${draftLevelSequence}`,
    name,
    levelOrder: 1,
    scope: "full",
    sampleRate: 100,
    executionMode: "single",
    assignmentMode: "automatic",
  };
}

/** 创建新建模式的最小表单副本，不写入 API Mock 数据。 */
function createDefaultFormModel(): QualityPlanInput {
  return {
    name: "",
    description: "",
    levels: [createDefaultLevel()],
  };
}

/** 模式或详情切换时替换独立草稿，并使上一份草稿的异步校验失效。 */
function resetFormModel() {
  formVersion += 1;
  validating.value = false;
  formModel.value = props.plan
    ? utils.cloneDeep<QualityPlanInput>(props.plan)
    : createDefaultFormModel();

  formRef.value?.clearValidate();
}

/** 首次直达和后续切换方案均回填；不深度监听，避免覆盖本地编辑。 */
watch(() => [props.mode, props.plan] as const, resetFormModel, {
  immediate: true,
});

/** 离开页面后不再让尚未完成的校验提交已卸载的草稿。 */
onBeforeUnmount(() => {
  formVersion += 1;
});

/** 返回抽检比例校验规则；全量仍显示禁用的 100%，不参与比例校验。 */
function getSampleRateRules(level: QualityPlanLevel): RuleObject[] {
  if (level.scope !== "sample") {
    return [];
  }

  return [
    {
      required: true,
      validator: (_rule, value) => {
        if (
          typeof value !== "number" ||
          !Number.isInteger(value) ||
          value < 1 ||
          value > 100
        ) {
          return Promise.reject(t("qualityPlan.validation.sampleRate"));
        }

        return Promise.resolve();
      },
    },
  ];
}

/** 切换检查范围并同步抽样比例，避免全量模式残留旧比例。 */
function handleScopeChange(index: number, value: unknown) {
  const level = formModel.value.levels[index];

  if (
    formDisabled.value ||
    !level ||
    (value !== "full" && value !== "sample")
  ) {
    return;
  }

  level.scope = value;
  level.sampleRate = value === "full" ? 100 : undefined;
  formRef.value?.clearValidate(["levels", index, "sampleRate"]);
}

/** 追加一个默认层级，层级顺序直接由数组位置表达。 */
function handleAddLevel() {
  if (formDisabled.value) {
    return;
  }

  const nextLevel = formModel.value.levels.length + 1;
  formModel.value.levels.push(
    createDefaultLevel(t("qualityPlan.level.title", { level: nextLevel })),
  );
  formModel.value.levels.forEach((level, index) => {
    level.levelOrder = index + 1;
  });
}

/** 删除层级前二次确认，并保证方案始终至少保留一级。 */
function handleRemoveLevel(index: number) {
  if (formDisabled.value || formModel.value.levels.length <= 1) {
    return;
  }

  const version = formVersion;
  Modal.confirm({
    title: t("qualityPlan.confirm.removeLevelTitle"),
    content: t("qualityPlan.confirm.removeLevelContent", {
      level: index + 1,
    }),
    okType: "danger",
    okText: t("qualityPlan.actions.confirmDelete"),
    cancelText: t("qualityPlan.actions.cancel"),
    onOk: () => {
      // 确认框打开后可能切换方案或开始提交，不修改已失效或锁定的草稿。
      if (version !== formVersion || formDisabled.value) return;
      formModel.value.levels.splice(index, 1);
      formModel.value.levels.forEach((level, levelIndex) => {
        level.levelOrder = levelIndex + 1;
      });
    },
  });
}

/** 取消或关闭返回列表；校验、提交期间保留当前表单，避免误触丢失输入。 */
function handleCancel() {
  if (busy.value) {
    return;
  }

  emit("cancel");
}

/** 校验并提交表单副本，提交失败由父组件保留并提示当前输入。 */
async function handleSubmit() {
  if (formDisabled.value || !formRef.value) {
    return;
  }

  const version = formVersion;
  validating.value = true;
  try {
    await formRef.value.validateFields();
    // 路由复用期间详情可能已切换，旧校验不能提交新草稿。
    if (version !== formVersion || props.detailLoading || props.submitting)
      return;
    emit("submit", utils.cloneDeep(formModel.value));
    // 等待父组件同步提交态，避免校验锁与提交锁之间出现重复点击窗口。
    await nextTick();
  } catch {
    if (version !== formVersion) return;
    validating.value = false;
    // 手动 validateFields 不触发表单 submit 的自动滚动，需要定位真实错误项。
    await nextTick();
    const field = scrollRef.value?.querySelector<HTMLElement>(
      ".ant-form-item-has-error",
    );
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
    field
      ?.querySelector<HTMLElement>("input:not(:disabled), textarea, button")
      ?.focus({ preventScroll: true });
  } finally {
    if (version === formVersion) validating.value = false;
  }
}
</script>

<template>
  <div class="quality-plan-form flex-column m-24">
    <div ref="scrollRef" class="qpf-scroll flex-1 pd-b-24">
      <a-spin class="qpf-loading" :spinning="detailLoading">
        <a-form
          v-if="!detailLoading"
          ref="formRef"
          :model="formModel"
          layout="vertical"
          :disabled="formDisabled"
        >
          <section class="qpf-section pd-24">
            <h2 class="qpf-section-title font-md m-b-8">
              <span class="m-r-4">1.</span>
              {{ $t("qualityPlan.form.basicTitle") }}
            </h2>
            <div class="qpf-content">
              <div class="qpf-description m-b-16">
                {{ $t("qualityPlan.modal.description") }}
              </div>
              <a-row :gutter="16">
                <a-col :span="24">
                  <a-form-item
                    :label="$t('qualityPlan.form.name')"
                    name="name"
                    :rules="[
                      {
                        required: true,
                        whitespace: true,
                        message: $t('qualityPlan.validation.name'),
                      },
                    ]"
                  >
                    <a-input
                      v-model:value="formModel.name"
                      :maxlength="50"
                      :placeholder="$t('qualityPlan.form.namePlaceholder')"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item
                    :label="$t('qualityPlan.form.description')"
                    name="description"
                  >
                    <a-textarea
                      v-model:value="formModel.description"
                      :maxlength="200"
                      :rows="2"
                      :placeholder="
                        $t('qualityPlan.form.descriptionPlaceholder')
                      "
                    />
                  </a-form-item>
                </a-col>
              </a-row>
            </div>
          </section>

          <section class="qpf-section pd-24">
            <h2 class="qpf-section-title font-md m-b-8">
              <span class="m-r-4">2.</span>
              {{ $t("qualityPlan.form.levelsTitle") }}
            </h2>
            <div class="qpf-content">
              <div class="qpf-level-heading flex-between gap-12 m-b-12">
                <div>
                  <div class="qpf-description">
                    {{ $t("qualityPlan.form.levelsDescription") }}
                  </div>
                </div>
                <a-button
                  v-if="!isReadonly"
                  :disabled="formDisabled"
                  @click="handleAddLevel"
                >
                  {{ $t("qualityPlan.actions.addLevel") }}
                </a-button>
              </div>

              <a-card
                v-for="(level, index) in formModel.levels"
                :key="level.draftKey"
                size="small"
                class="qpf-level-card m-b-12"
              >
                <template #title>
                  {{ $t("qualityPlan.level.title", { level: index + 1 }) }}
                </template>
                <template #extra>
                  <a-tooltip
                    v-if="!isReadonly"
                    :title="$t('qualityPlan.actions.removeLevel')"
                  >
                    <a-button
                      type="text"
                      danger
                      :disabled="formDisabled || formModel.levels.length <= 1"
                      :aria-label="$t('qualityPlan.actions.removeLevel')"
                      @click="handleRemoveLevel(index)"
                    >
                      <template #icon><DeleteOutlined /></template>
                    </a-button>
                  </a-tooltip>
                </template>

                <a-row :gutter="16">
                  <a-col :span="8">
                    <a-form-item
                      :label="$t('qualityPlan.form.levelName')"
                      :name="['levels', index, 'name']"
                      :rules="[
                        {
                          required: true,
                          whitespace: true,
                          message: $t('qualityPlan.validation.levelName'),
                        },
                      ]"
                    >
                      <a-input
                        v-model:value="level.name"
                        :maxlength="50"
                        :placeholder="
                          $t('qualityPlan.form.levelNamePlaceholder')
                        "
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :span="8">
                    <a-form-item
                      :label="$t('qualityPlan.form.scope')"
                      :name="['levels', index, 'scope']"
                    >
                      <a-select
                        v-model:value="level.scope"
                        @change="handleScopeChange(index, $event)"
                      >
                        <a-select-option
                          v-for="option in QUALITY_PLAN_SCOPE_OPTIONS"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ $t(option.labelKey) }}
                        </a-select-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                  <a-col :span="8">
                    <a-form-item
                      :label="$t('qualityPlan.form.sampleRate')"
                      :name="['levels', index, 'sampleRate']"
                      :rules="getSampleRateRules(level)"
                    >
                      <a-input-number
                        v-model:value="level.sampleRate"
                        class="w-full"
                        :min="1"
                        :max="100"
                        :precision="0"
                        :disabled="formDisabled || level.scope === 'full'"
                      >
                        <template #addonAfter>%</template>
                      </a-input-number>
                    </a-form-item>
                  </a-col>
                </a-row>

                <a-row :gutter="16">
                  <a-col :span="8">
                    <a-form-item
                      :label="$t('qualityPlan.form.executionMode')"
                      :name="['levels', index, 'executionMode']"
                    >
                      <a-select v-model:value="level.executionMode" disabled>
                        <a-select-option
                          v-for="option in QUALITY_EXECUTION_MODE_OPTIONS"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ $t(option.labelKey) }}
                        </a-select-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                  <a-col :span="8">
                    <a-form-item
                      :label="$t('qualityPlan.form.assignmentMode')"
                      :name="['levels', index, 'assignmentMode']"
                    >
                      <a-select v-model:value="level.assignmentMode" disabled>
                        <a-select-option
                          v-for="option in QUALITY_ASSIGNMENT_MODE_OPTIONS"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ $t(option.labelKey) }}
                        </a-select-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-card>
            </div>
          </section>
        </a-form>
      </a-spin>
    </div>

    <footer class="qpf-actions flex gap-12 pd-x-24 pd-y-16">
      <a-button v-if="!isReadonly" :disabled="busy" @click="handleCancel">
        {{ $t("qualityPlan.actions.cancel") }}
      </a-button>
      <a-button v-if="isReadonly" type="primary" @click="handleCancel">
        {{ $t("qualityPlan.actions.close") }}
      </a-button>
      <a-button
        v-else
        type="primary"
        :loading="busy"
        :disabled="detailLoading"
        @click="handleSubmit"
      >
        {{ submitText }}
      </a-button>
    </footer>
  </div>
</template>

<style scoped lang="less">
.quality-plan-form {
  box-sizing: border-box;
  width: calc(100% - 48px);
  height: calc(100% - 48px);
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
}

.qpf-scroll {
  overflow-y: auto;
}

/* 详情表单尚未挂载时仍预留正文高度，让加载指示保持可见。 */
.qpf-loading {
  min-height: 100%;
}

.qpf-level-heading {
  align-items: flex-start;
}

.qpf-description {
  color: var(--dm-text-3);
  line-height: 1.5;
}

.qpf-section-title {
  color: var(--dm-text);
  font-weight: 600;
}

.qpf-actions {
  flex: 0 0 auto;
  border-top: 1px solid var(--dm-border);
  background: var(--dm-bg-container);
}

.qpf-level-card :deep(.ant-card-head-title) {
  color: var(--dm-text);
}

/* 桌面内容宽度与新增项目一致，较窄视口使用完整可用空间。 */
@media (width > 1200px) {
  .qpf-content {
    width: 60%;
  }
}

@media (width <= 640px) {
  .qpf-section {
    padding: 16px;
  }

  .qpf-level-heading {
    align-items: stretch;
    flex-direction: column;
  }

  .qpf-level-heading :deep(.ant-btn) {
    width: 100%;
  }

  .qpf-level-card :deep(.ant-col-8) {
    max-width: 100%;
    flex: 0 0 100%;
  }
}
</style>
