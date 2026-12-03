<script setup lang="ts">
import { computed, ref } from "vue";
import { message } from "ant-design-vue";
import { CopyOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import {
  extractPromptVariables,
  PROMPT_SYSTEM_VARIABLES,
} from "./prompt-variables";

const props = withDefaults(
  defineProps<{
    prompt: string;
    readonly?: boolean;
  }>(),
  {
    readonly: false,
  },
);

const emit = defineEmits<{
  insert: [token: string];
}>();

const { t } = useI18n();
const schemaExpanded = ref(false);

const usedSet = computed(() => new Set(extractPromptVariables(props.prompt)));

/** 按正文中变量出现状态组装只读/快捷插入视图，避免在模板内写复杂判断。 */
const variableCards = computed(() =>
  PROMPT_SYSTEM_VARIABLES.map((item) => ({
    ...item,
    description: t(item.descriptionKey),
    referenced: usedSet.value.has(item.key),
    hasSchema: Boolean(item.schemaJson),
  })),
);

/** 切换标准 Schema 展开态，方便创建或编辑时核对字段枚举。 */
function toggleSchema(): void {
  schemaExpanded.value = !schemaExpanded.value;
}

/** 一键复制完整标准 JSON Schema，供联调或外部校验使用。 */
async function handleCopySchema(schemaJson?: string): Promise<void> {
  if (!schemaJson) return;
  try {
    await navigator.clipboard.writeText(schemaJson);
    message.success(t("promptTemplates.variables.schemaCopied"));
  } catch {
    message.error(t("promptTemplates.trial.copyFailed"));
  }
}
</script>

<template>
  <section
    class="prompt-variable-definitions"
    :aria-label="t('promptTemplates.variables.title')"
  >
    <header class="pvd-header flex-between items-center gap-12">
      <h2 class="pvd-heading font-md m-0">
        {{ t("promptTemplates.variables.title") }}
      </h2>
      <span class="pvd-count font-xs">
        {{
          t("promptTemplates.variables.count", {
            count: variableCards.length,
          })
        }}
      </span>
    </header>

    <div class="pvd-list gap-12">
      <article v-for="item in variableCards" :key="item.key" class="pvd-card">
        <div class="pvd-card-top flex-between items-center gap-8">
          <div class="pvd-name-group items-center gap-8">
            <span class="pvd-index font-xs font-bold">{{
              item.indexLabel
            }}</span>
            <code class="pvd-token font-sm">{{ item.token }}</code>
          </div>
          <div class="pvd-status-group items-center gap-8">
            <a-tag
              :color="item.referenced ? 'processing' : 'default'"
              class="m-0"
            >
              {{
                t(
                  item.referenced
                    ? "promptTemplates.variables.referenced"
                    : "promptTemplates.variables.unreferenced",
                )
              }}
            </a-tag>
            <a-button
              v-if="!readonly && !item.referenced"
              type="link"
              size="small"
              class="pvd-insert-btn"
              @click="emit('insert', item.token)"
            >
              {{ t("promptTemplates.variables.insertAction") }}
            </a-button>
          </div>
        </div>

        <div class="pvd-meta-grid">
          <div class="pvd-meta-row">
            <span class="pvd-label font-xs">{{
              t("promptTemplates.variables.typeLabel")
            }}</span>
            <span class="pvd-pill pvd-pill--neutral font-xs">{{
              item.typeLabel
            }}</span>
          </div>
          <div class="pvd-meta-row">
            <span class="pvd-label font-xs">{{
              t("promptTemplates.variables.categoryLabel")
            }}</span>
            <span class="pvd-pill pvd-pill--system font-xs">{{
              t("promptTemplates.variables.categorySystem")
            }}</span>
          </div>
        </div>

        <div class="pvd-detail-row">
          <span class="pvd-label font-xs">{{
            t("promptTemplates.variables.descriptionLabel")
          }}</span>
          <span class="pvd-value font-sm">{{ item.description }}</span>
        </div>

        <div class="pvd-detail-row">
          <span class="pvd-label font-xs">{{
            t("promptTemplates.variables.exampleLabel")
          }}</span>
          <div v-if="item.hasSchema" class="pvd-schema-wrap">
            <div class="pvd-schema-summary items-center gap-8">
              <span class="pvd-value font-sm">{{
                t("promptTemplates.variables.items.schema.summary")
              }}</span>
              <a-button
                type="link"
                size="small"
                class="pvd-inline-action"
                @click="toggleSchema"
              >
                {{
                  t(
                    schemaExpanded
                      ? "promptTemplates.variables.collapseSchema"
                      : "promptTemplates.variables.expandSchema",
                  )
                }}
              </a-button>
              <a-button
                type="text"
                size="small"
                :aria-label="t('promptTemplates.variables.copySchema')"
                :title="t('promptTemplates.variables.copySchema')"
                @click="handleCopySchema(item.schemaJson)"
              >
                <template #icon><CopyOutlined /></template>
              </a-button>
            </div>
            <pre v-if="schemaExpanded" class="pvd-schema-code font-xs">{{
              item.schemaJson
            }}</pre>
          </div>
          <code v-else class="pvd-example-code font-xs">{{
            item.exampleText
          }}</code>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.prompt-variable-definitions {
  width: 100%;
}

.pvd-header {
  margin-bottom: 16px;
}

.pvd-heading {
  line-height: 22px;
  font-weight: 600;
  color: var(--dm-text);
}

.pvd-count {
  color: var(--dm-text-3);
}

.pvd-list {
  display: flex;
  flex-direction: column;
}

.pvd-card {
  padding: 16px 20px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.pvd-card-top {
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.pvd-name-group,
.pvd-status-group {
  display: inline-flex;
  flex-wrap: wrap;
}

.pvd-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--dm-primary);
  color: #ffffff;
}

.pvd-token {
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(22, 119, 255, 0.1);
  color: var(--dm-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.pvd-insert-btn,
.pvd-inline-action {
  padding: 0 4px;
  height: auto;
}

.pvd-meta-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin-bottom: 10px;
}

.pvd-meta-row,
.pvd-detail-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.pvd-detail-row + .pvd-detail-row {
  margin-top: 8px;
}

.pvd-label {
  flex: 0 0 40px;
  line-height: 24px;
  color: var(--dm-text-3);
}

.pvd-value {
  line-height: 24px;
  color: var(--dm-text);
}

.pvd-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 10px;
  border-radius: 999px;
  line-height: 20px;
}

.pvd-pill--neutral {
  border: 1px solid var(--dm-border);
  background: var(--dm-bg-layout);
  color: var(--dm-text-2);
}

.pvd-pill--system {
  background: rgba(22, 119, 255, 0.1);
  color: var(--dm-primary);
}

.pvd-example-code {
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--dm-bg-layout);
  color: var(--dm-text-2);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  line-height: 20px;
}

.pvd-schema-wrap {
  flex: 1 1 auto;
  min-width: 0;
}

.pvd-schema-summary {
  display: flex;
  flex-wrap: wrap;
}

.pvd-schema-code {
  max-height: 280px;
  margin: 10px 0 0;
  padding: 12px 14px;
  overflow: auto;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-bg-layout);
  color: var(--dm-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  line-height: 1.5;
  white-space: pre;
}
</style>
