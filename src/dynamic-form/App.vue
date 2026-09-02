<template>
  <ConfigProvider :theme="themeConfig">
    <main
      class="dynamic-form-demo"
      :class="{
        'dynamic-form-demo--embedded': !standaloneDemo,
        'dynamic-form-demo--embedded-dark':
          !standaloneDemo && currentTheme === 'dark',
        'dynamic-form-demo--embedded-light':
          !standaloneDemo && currentTheme === 'light',
      }"
    >
      <div v-if="standaloneDemo" class="demo-banner">
        独立 dynamic-form Demo：当前为本地 sample schema，未连接宿主页面。
      </div>
      <div v-if="errorMessage" class="error-banner">{{ errorMessage }}</div>

      <section v-if="context.schema.length > 0" class="form-panel">
        <div v-for="field in visibleFields" :key="field.id" class="form-field">
          <div class="field-label">
            <span>{{ field.label || field.name }}</span>
            <span v-if="field.unit" class="field-unit"
              >（{{ field.unit }}）</span
            >
            <span v-if="field.required" class="required-mark">*</span>
            <a-tooltip v-if="field.description" :title="field.description">
              <QuestionCircleOutlined class="description-icon" />
            </a-tooltip>
          </div>

          <RadioGroup
            v-if="field.type === 'RADIO'"
            :value="getValue(field.id)"
            :disabled="isDisabled(field)"
            :options="field.options || []"
            @change="handleValueChange(field.id, $event.target.value)"
          />
          <CheckboxGroup
            v-else-if="field.type === 'MULTI_SELECTION'"
            :value="asArray(getValue(field.id))"
            :disabled="isDisabled(field)"
            :options="field.options || []"
            @change="handleValueChange(field.id, $event)"
          />
          <Select
            v-else-if="field.type === 'DROPDOWN'"
            :value="getValue(field.id)"
            :disabled="isDisabled(field)"
            :options="field.options || []"
            allow-clear
            @change="handleValueChange(field.id, $event)"
          />
          <Input
            v-else-if="field.type === 'TEXT'"
            :value="asString(getValue(field.id))"
            :disabled="isDisabled(field)"
            @update:value="handleValueChange(field.id, $event)"
          />
          <InputNumber
            v-else-if="field.type === 'NUMBER'"
            :value="asNumber(getValue(field.id))"
            :disabled="isDisabled(field)"
            :min="toNumber(field.minValue)"
            :max="toNumber(field.maxValue)"
            @change="handleValueChange(field.id, $event)"
          />
          <LegacyDateTimePicker
            v-else-if="field.type === 'DATE'"
            :value="asString(getValue(field.id))"
            :disabled="isDisabled(field)"
            @change="handleValueChange(field.id, $event)"
            @open-change="handleDatePickerOpenChange"
          />
          <Select
            v-else-if="field.type === 'BOOLEAN'"
            :value="asBooleanSelectValue(getValue(field.id))"
            :disabled="isDisabled(field)"
            allow-clear
            :options="booleanOptions"
            @change="handleBooleanChange(field.id, $event)"
          />
          <div v-if="validationErrors[field.id]" class="field-error">
            {{ formatError(validationErrors[field.id]) }}
          </div>
        </div>
      </section>
      <a-empty v-else description="等待宿主页面发送动态表单 schema" />

      <div class="form-actions">
        <a-button size="small" @click="handleValidate">校验表单</a-button>
        <span
          v-if="lastValidation !== undefined"
          :class="lastValidation ? 'valid' : 'invalid'"
        >
          {{ lastValidation ? "校验通过" : "存在字段问题" }}
        </span>
      </div>
    </main>
  </ConfigProvider>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  toRaw,
} from "vue";
import {
  Button as AButton,
  ConfigProvider,
  Empty as AEmpty,
  Tooltip as ATooltip,
  theme,
} from "ant-design-vue";
import {
  CheckboxGroup,
  Input,
  InputNumber,
  RadioGroup,
  Select,
} from "ant-design-vue";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";
import LegacyDateTimePicker from "./LegacyDateTimePicker.vue";
import {
  createDynamicFormMessage,
  isDynamicFormMessage,
  type DynamicFormChangePayload,
  type DynamicFormContext,
  type DynamicFormInitPayload,
  type DynamicFormMessage,
  type DynamicFormResizePayload,
  type DynamicFormValidationPayload,
} from "./protocol";
import type {
  DynamicFormField,
  DynamicFormValidationError,
  DynamicFormValidationErrors,
  DynamicFormTheme,
  DynamicFormValues,
} from "./types";
import { validateDynamicForm } from "./validation";

const sampleSchema: DynamicFormField[] = [
  {
    id: "color",
    type: "RADIO",
    name: "color",
    label: "颜色",
    required: true,
    options: [
      { value: "red", label: "红色" },
      { value: "blue", label: "蓝色" },
    ],
    value: "red",
  },
  {
    id: "material",
    type: "DROPDOWN",
    name: "material",
    label: "材质",
    options: [
      { value: "metal", label: "金属" },
      { value: "plastic", label: "塑料" },
    ],
    value: "metal",
  },
  {
    id: "tags",
    type: "MULTI_SELECTION",
    name: "tags",
    label: "标签集合",
    options: [
      { value: "front", label: "前景" },
      { value: "important", label: "重点" },
    ],
    value: [],
  },
  {
    id: "description",
    type: "TEXT",
    name: "description",
    label: "描述",
    description: "用于验证文本字段渲染。",
    value: "",
  },
  {
    id: "score",
    type: "NUMBER",
    name: "score",
    label: "评分",
    required: true,
    minValue: 0,
    maxValue: 100,
    value: 80,
  },
  {
    id: "capturedAt",
    type: "DATE",
    name: "capturedAt",
    label: "采集时间",
    value: "2026-08-25 10:00:00",
  },
  {
    id: "visible",
    type: "BOOLEAN",
    name: "visible",
    label: "是否可见",
    value: true,
  },
  {
    id: "redNote",
    type: "TEXT",
    name: "redNote",
    label: "红色备注",
    parent: "color",
    parentValue: "red",
    value: "",
  },
];

const booleanOptions = [
  { value: "true", label: "是" },
  { value: "false", label: "否" },
];
const standaloneDemo = ref(window.parent === window);
const currentTheme = ref<DynamicFormTheme>("dark");
const errorMessage = ref("");
const lastValidation = ref<boolean>();
const validationErrors = reactive<DynamicFormValidationErrors>({});
const context = reactive<DynamicFormContext>({
  objectId: "standalone-demo",
  revision: 0,
  schema: standaloneDemo.value ? sampleSchema : [],
  values: standaloneDemo.value ? getInitialValues(sampleSchema) : {},
  theme: currentTheme.value,
});

const themeConfig = computed(() => ({
  algorithm:
    currentTheme.value === "dark"
      ? theme.darkAlgorithm
      : theme.defaultAlgorithm,
  token: {
    colorPrimary: "#1677ff",
  },
}));

const visibleFields = computed(() =>
  context.schema.filter((field) => {
    if (!field.parent) return true;
    const parentValue = context.values[field.parent];
    return Array.isArray(parentValue)
      ? parentValue.includes(field.parentValue)
      : parentValue === field.parentValue;
  }),
);

/** 监听宿主消息，统一处理初始化、上下文刷新和校验请求。 */
function handleMessage(event: MessageEvent<unknown>) {
  if (event.source !== window.parent || !isDynamicFormMessage(event.data))
    return;
  const message = event.data as DynamicFormMessage;
  if (message.event === "INIT" || message.event === "SET_CONTEXT") {
    applyContext(message.payload as DynamicFormInitPayload);
    standaloneDemo.value = false;
    return;
  }
  if (message.event === "REQUEST_VALIDATE") {
    handleValidate();
  }
}

/** 将宿主发送的 schema/value 快照替换为 iframe 当前渲染上下文。 */
function applyContext(payload: DynamicFormInitPayload) {
  if (!payload || !Array.isArray(payload.schema) || !payload.values) {
    sendError("收到的动态表单上下文无效");
    return;
  }
  context.objectId = payload.objectId;
  context.revision = payload.revision;
  context.schema = payload.schema;
  context.values = { ...payload.values };
  currentTheme.value = payload.theme === "light" ? "light" : "dark";
  context.theme = currentTheme.value;
  applyThemeClass(currentTheme.value);
  Object.keys(validationErrors).forEach((key) => delete validationErrors[key]);
  lastValidation.value = undefined;
  notifyResize();
}

/** 把字段变化同步给宿主，并保留 iframe 当前值快照用于联动。 */
function handleValueChange(name: string, value: unknown) {
  const plainValue = toPlainData(value);
  context.values[name] = plainValue;
  const field = context.schema.find((item) => item.id === name);
  console.info("[dynamic-form] 表单项变更", {
    title: field?.label || field?.name || name,
    value: plainValue,
  });
  const payload: DynamicFormChangePayload = {
    name,
    value: plainValue,
    values: toPlainData(context.values),
  };
  sendMessage("CHANGE", payload);
  notifyResize();
}

/** Ant Select 不接受布尔值作为 value，界面用字符串选项，回传时再恢复原始布尔类型。 */
function asBooleanSelectValue(value: unknown) {
  return typeof value === "boolean" ? String(value) : undefined;
}

function handleBooleanChange(name: string, value: unknown) {
  handleValueChange(
    name,
    value === "true" ? true : value === "false" ? false : undefined,
  );
}

/** 日期弹层打开或关闭后重新计算 iframe 高度，让外层属性面板统一承接滚动。 */
function handleDatePickerOpenChange() {
  notifyResize();
}

/** 执行字段校验并回传字段错误，不触发任何业务保存请求。 */
function handleValidate() {
  console.info("[dynamic-form] 校验当前表单数据", {
    values: toPlainData(context.values),
  });
  Object.keys(validationErrors).forEach((key) => delete validationErrors[key]);
  Object.assign(
    validationErrors,
    validateDynamicForm(context.schema, context.values),
  );
  const payload: DynamicFormValidationPayload = {
    valid: Object.keys(validationErrors).length === 0,
    errors: { ...validationErrors },
  };
  lastValidation.value = payload.valid;
  sendMessage("VALIDATE_RESULT", payload);
  notifyResize();
}

function sendMessage<T>(
  event: "READY" | "CHANGE" | "VALIDATE_RESULT" | "RESIZE" | "ERROR",
  payload?: T,
) {
  if (window.parent === window) return;
  const parentOrigin = document.referrer
    ? new URL(document.referrer).origin
    : "*";
  window.parent.postMessage(
    createDynamicFormMessage(event, toPlainData(payload), {
      objectId: context.objectId,
      revision: context.revision,
    }),
    parentOrigin,
  );
}

/** 将 Vue Proxy 和嵌套响应式数组转换为可跨窗口结构化克隆的纯数据。 */
function toPlainData<T>(value: T): T {
  if (value === undefined) return value;
  const rawValue = toRaw(value);
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(rawValue);
    } catch {
      // 嵌套响应式代理无法直接克隆时，退回 JSON 快照传输。
    }
  }
  return JSON.parse(JSON.stringify(rawValue)) as T;
}

function sendError(message: string) {
  errorMessage.value = message;
  sendMessage("ERROR", { message });
}

function notifyResize() {
  nextTick(() => {
    const popupBottom = Array.from(
      document.querySelectorAll<HTMLElement>(".legacy-date-picker__popup"),
    ).reduce(
      (max, element) => Math.max(max, element.getBoundingClientRect().bottom),
      0,
    );
    sendMessage<DynamicFormResizePayload>("RESIZE", {
      height: Math.max(document.body.scrollHeight, Math.ceil(popupBottom)),
    });
  });
}

function getValue(name: string) {
  return context.values[name];
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asNumber(value: unknown) {
  return typeof value === "number"
    ? value
    : value == null || value === "" || typeof value === "boolean"
      ? undefined
      : Number(value);
}

function toNumber(value: unknown) {
  if (value === undefined || value === "") return undefined;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
}

function isDisabled(field: DynamicFormField) {
  return Boolean(context.disabled || field.readOnly);
}

function formatError(error?: DynamicFormValidationError) {
  if (!error) return "";
  const labels: Record<DynamicFormValidationError["code"], string> = {
    required: "该字段不能为空",
    type: "字段值格式不正确",
    min: `不能小于 ${error.bound ?? ""}`,
    max: `不能大于 ${error.bound ?? ""}`,
    option: "枚举值已失效",
    schema: "字段规则配置无效",
  };
  return labels[error.code];
}

function getInitialValues(schema: DynamicFormField[]): DynamicFormValues {
  return Object.fromEntries(schema.map((field) => [field.id, field.value]));
}

/** 根据宿主显式参数切换管理端主题类，不读取宿主或系统主题状态。 */
function applyThemeClass(nextTheme: DynamicFormTheme) {
  document.documentElement.classList.toggle("theme-dark", nextTheme === "dark");
  document.documentElement.classList.toggle(
    "theme-light",
    nextTheme === "light",
  );
}

onMounted(() => {
  applyThemeClass(currentTheme.value);
  window.addEventListener("message", handleMessage);
  sendMessage("READY");
  notifyResize();
});

onBeforeUnmount(() => window.removeEventListener("message", handleMessage));
</script>

<style scoped lang="less">
.dynamic-form-demo {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 12px;
  background: var(--dm-bg-container);
}

.dynamic-form-demo--embedded {
  min-height: 0;
  padding: 0;
}

.dynamic-form-demo--embedded-dark {
  background: #111827;
}

.dynamic-form-demo--embedded-light {
  background: #fff;
}

.demo-banner,
.error-banner {
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 12px;
}

.demo-banner {
  color: var(--dm-info);
  background: var(--dm-info-bg);
}

.error-banner {
  color: var(--dm-error);
  background: var(--dm-error-bg);
}

.form-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-field {
  min-width: 0;
}

.field-label {
  margin-bottom: 5px;
  color: var(--dm-text-2);
  font-size: 13px;
}

.field-unit {
  color: var(--dm-text-3);
}

.required-mark,
.field-error,
.invalid {
  color: var(--dm-error);
}

.required-mark {
  margin-left: 3px;
}

.description-icon {
  margin-left: 5px;
  color: var(--dm-text-3);
}

.field-error {
  margin-top: 4px;
  font-size: 12px;
}

.form-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
}

.valid {
  color: var(--dm-success);
  font-size: 12px;
}

:deep(.ant-input),
:deep(.ant-input-number),
:deep(.ant-picker),
:deep(.ant-select),
:deep(.ant-checkbox-group),
:deep(.ant-radio-group) {
  width: 100%;
}

:deep(.ant-radio-group),
:deep(.ant-checkbox-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
