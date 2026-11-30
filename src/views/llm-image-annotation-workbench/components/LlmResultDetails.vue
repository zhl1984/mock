<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import LlmAnnotationResult from "@/components/LlmAnnotationResult.vue";
import {
  previewLlmResult,
  readJsonPath,
  writeJsonPath,
} from "@/api/llm-image-project";
import type {
  JsonValue,
  LlmMappedObject,
  LlmResultMapping,
  LlmSampleResult,
} from "@/api/llm-image-project/types";

/**
 * 右侧结果编辑区与现有对象列表共用一个面板，不创建第二套画布。
 * current是可提交版本；原始输出及历史归属数据集样本结果版本。
 * 面板内直接修订，本组件不持久化，校验成功后交给工作台原保存动作。
 * 所有字段路径取自项目映射，不按模型类别或字段值猜测含义。
 * 对象属性可能是嵌套记录，也可能是单个score，统一按JSON输入。
 * 标签与长描述分别保留整图语义，不复制到每个检测目标上。
 * 模型输出仅作为文本展示，提示词或JSON中的标记不会作为HTML执行。
 * 父组件切样本或做审核操作前调用flush，非法草稿会阻止离开。
 */

const props = defineProps<{
  current: JsonValue;
  raw: JsonValue;
  mapping: LlmResultMapping;
  width: number;
  height: number;
  history: LlmSampleResult["history"];
  selectedObject?: LlmMappedObject;
  canEdit: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  change: [value: JsonValue];
  dirty: [];
  selectObject: [id: string];
}>();
const { t } = useI18n();
/** 默认只展示本图结果，提示词与协议不混进审核内容。 */
const result = computed(() =>
  previewLlmResult(props.current, props.mapping, props.width, props.height),
);
/** 分区只按项目已配置的映射显隐，不给纯语义任务补造目标区。 */
const visibleSections = computed(() => ({
  caption: Boolean(props.mapping.captionPath),
  tags: Boolean(props.mapping.tagsPath),
  objects: Boolean(props.mapping.objectsPath),
}));
const json = ref("");
const tagDrafts = ref<Record<string, string>>({});
const caption = ref("");
const label = ref("");
const attributes = ref("");
const error = ref("");
const changed = new Set<string>();
// 审核权限来自实际任务；繁忙期间也不能修改正在提交的版本。
const disabled = computed(() => !props.canEdit || props.busy);
// 工作台已按当前可见目标顺序重排ID，这里只负责相对字段定位。
const objectPath = computed(() =>
  props.selectedObject
    ? `${props.mapping.objectsPath}[${Number(props.selectedObject.id.replace("object-", "")) - 1}]`
    : "",
);

/** JSON只序列化为文本展示，不解释执行模型内容。 */
function format(value: JsonValue | undefined): string {
  return JSON.stringify(value ?? null, null, 2);
}

/** 切样本、应用修改及切对象后恢复受控字段；无效输入在应用失败时仍保留。 */
watch(
  () => [props.current, props.selectedObject?.id],
  () => {
    json.value = format(props.current);
    tagDrafts.value = Object.fromEntries(
      Object.entries(result.value.tags).map(([key, value]) => [
        key,
        typeof value === "string" ? value : format(value),
      ]),
    );
    const text = props.mapping.captionPath
      ? readJsonPath(props.current, props.mapping.captionPath)
      : "";
    caption.value = typeof text === "string" ? text : "";
    label.value = props.selectedObject?.label ?? "";
    attributes.value = format(
      objectPath.value && props.mapping.attributesPath
        ? readJsonPath(
            props.current,
            `${objectPath.value}.${props.mapping.attributesPath}`,
          )
        : {},
    );
    changed.clear();
    error.value = "";
  },
  { immediate: true },
);

/** 输入只标记脏字段；保存前统一校验，避免半截JSON覆盖有效结果。 */
function handleInput(event: Event): void {
  if (disabled.value) return;
  if (
    !(
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    )
  )
    return;
  const field = event.target.dataset.field;
  // 未登记字段不进入提交集合，避免容器内其他输入触发隐式数据修改。
  if (!field) return;
  const values: Record<string, { value: string }> = {
    json,
    caption,
    label,
    attributes,
  };
  const target = values[field];
  if (!target) return;
  target.value = event.target.value;
  changed.add(field);
  emit("dirty");
}

/** 标签逐字段编辑；暂存文本，保留数字、数组和对象的原JSON类型。 */
function handleTagInput(event: Event): void {
  if (disabled.value) return;
  const target = event.target;
  if (
    !(
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement
    )
  )
    return;
  const key = target.dataset.tag;
  if (
    key === undefined ||
    !Object.prototype.hasOwnProperty.call(result.value.tags, key)
  )
    return;
  tagDrafts.value[key] = target.value;
  changed.add(`tag:${key}`);
  emit("dirty");
}

/**
 * 先合并完整JSON草稿，再写入单独编辑的映射字段，未知内容保持原样。
 * 解析或坐标校验失败时只显示错误，不发出替换事件，不清空用户输入。
 * 对象索引来自本次API映射对象，不能按类别名猜测对应关系。
 */
function flush(): boolean {
  if (!changed.size || disabled.value) return true;
  try {
    // 完整JSON是基础；同批单字段编辑随后覆盖明确映射的位置。
    let next: JsonValue = changed.has("json")
      ? JSON.parse(json.value)
      : props.current;
    // 仅替换修改的标签，键名中的点和括号按原始键保留，不当作路径执行。
    const editedTags = Object.keys(tagDrafts.value).filter((key) =>
      changed.has(`tag:${key}`),
    );
    if (editedTags.length) {
      const nextTags = { ...result.value.tags };
      for (const key of editedTags) {
        nextTags[key] =
          typeof result.value.tags[key] === "string"
            ? tagDrafts.value[key]!
            : JSON.parse(tagDrafts.value[key]!);
      }
      next = writeJsonPath(next, props.mapping.tagsPath, nextTags);
    }
    // 长描述保留用户空白与换行，不用trim改变原始语义。
    if (changed.has("caption"))
      next = writeJsonPath(next, props.mapping.captionPath, caption.value);
    // 类别与可选模板关联独立；修改模型类别不会静默套用平台模板。
    if (changed.has("label") && objectPath.value)
      next = writeJsonPath(
        next,
        `${objectPath.value}.${props.mapping.labelPath}`,
        label.value,
      );
    // 单个score和完整属性对象都沿用原字段的JSON形态。
    if (changed.has("attributes") && objectPath.value)
      next = writeJsonPath(
        next,
        `${objectPath.value}.${props.mapping.attributesPath}`,
        JSON.parse(attributes.value),
      );
    // 几何、标签和caption同时校验，局部编辑也不能提交坏的整份结果。
    previewLlmResult(next, props.mapping, props.width, props.height);
    emit("change", next);
    // 成功发出受控变更后才清除脏状态，错误分支保留完整输入。
    changed.clear();
    error.value = "";
    return true;
  } catch (failure) {
    error.value =
      failure instanceof SyntaxError
        ? t("llmImageWorkbench.invalidJson")
        : failure instanceof Error
          ? failure.message
          : t("llmImageWorkbench.invalidJson");
    return false;
  }
}
defineExpose({ flush });
</script>

<template>
  <section class="llm-result-details font-base">
    <LlmAnnotationResult
      :result="result"
      :selected-object-id="selectedObject?.id"
      :show-caption="visibleSections.caption"
      :show-tags="visibleSections.tags"
      :show-objects="visibleSections.objects"
      @select-object="emit('selectObject', $event)"
    >
      <template v-if="canEdit" #caption>
        <textarea
          :value="caption"
          data-field="caption"
          class="lrd-control lrd-description"
          :aria-label="t('llmImageWorkbench.caption')"
          :disabled="disabled"
          rows="4"
          @input="handleInput"
          @blur="flush"
        />
      </template>
      <template v-if="canEdit" #tag="{ tag }">
        <dd class="m-0">
          <textarea
            v-if="tag.narrative"
            :value="tagDrafts[tag.key]"
            :data-tag="tag.key"
            class="lrd-control lrd-description"
            :aria-label="tag.label"
            :disabled="disabled"
            rows="3"
            @input="handleTagInput"
            @blur="flush"
          />
          <input
            v-else
            :value="tagDrafts[tag.key]"
            :data-tag="tag.key"
            class="lrd-control lrd-control--pill"
            :aria-label="tag.label"
            :disabled="disabled"
            @input="handleTagInput"
            @blur="flush"
          />
        </dd>
      </template>
      <template #object-editor>
        <div v-if="selectedObject && canEdit" class="flex-column gap-8 m-t-12">
          <label class="lrd-label">
            {{ t("llmImageWorkbench.label") }}
            <input
              :value="label"
              data-field="label"
              class="lrd-control"
              :aria-label="t('llmImageWorkbench.label')"
              :disabled="disabled"
              @input="handleInput"
              @blur="flush"
            />
          </label>
          <label v-if="mapping.attributesPath" class="lrd-label">
            {{ t("llmImageWorkbench.attributes") }}
            <textarea
              :value="attributes"
              data-field="attributes"
              class="lrd-control"
              :aria-label="t('llmImageWorkbench.attributes')"
              :disabled="disabled"
              rows="4"
              @input="handleInput"
              @blur="flush"
            />
          </label>
        </div>
      </template>
      <details v-if="canEdit" class="lrd-section">
        <summary>{{ t("llmImageWorkbench.json") }}</summary>
        <textarea
          :value="json"
          data-field="json"
          class="lrd-control"
          :aria-label="t('llmImageWorkbench.json')"
          :disabled="disabled"
          rows="12"
          @input="handleInput"
          @blur="flush"
        />
      </details>
      <p v-if="error" class="lrd-error m-0" role="alert">{{ error }}</p>
    </LlmAnnotationResult>
  </section>
</template>

<style scoped>
.llm-result-details {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  color: var(--iaw-text);
  --lrd-background: var(--iaw-card-bg);
  --lrd-border: var(--iaw-card-border);
  --lrd-control-border: var(--iaw-control-border);
  --lrd-selected-text: var(--iaw-text-hover);
  --lrd-foreground: var(--iaw-text);
  --lrd-muted: var(--iaw-text-muted);
  --lrd-pill: var(--iaw-card-bg);
}
.lrd-description {
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.lrd-section {
  padding: 10px 0;
}
.lrd-section summary {
  cursor: pointer;
}
.lrd-label {
  display: grid;
  gap: 8px;
}
.lrd-control {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--lrd-control-border);
  border-radius: 3px;
  background: var(--lrd-background);
  color: inherit;
  font: inherit;
  resize: vertical;
}
.lrd-control--pill {
  width: 100%;
  max-width: 100%;
}
.lrd-control:focus {
  outline: 0;
  border-color: var(--dm-primary);
}
.lrd-control:disabled {
  cursor: not-allowed;
  color: var(--lrd-muted);
}
.lrd-error {
  color: var(--dm-error);
}
</style>
