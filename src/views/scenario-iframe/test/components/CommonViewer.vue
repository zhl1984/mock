<script setup lang="ts">
import { generateId } from "@/utils/id";
import { computed, createVNode, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { Modal, message } from "ant-design-vue";
import { ExclamationCircleFilled } from "@ant-design/icons-vue";
import type { ViewerObject } from "@/views/scenario-iframe/test/types";

const props = defineProps<{
  items: ViewerObject[];
  activeId: string | null;
  editable: boolean;
}>();
const emit = defineEmits<{
  upsert: [item: ViewerObject];
  remove: [ids: string[]];
  select: [id: string | null];
}>();
const { t } = useI18n();
const search = ref("");
const draft = reactive<ViewerObject>({
  id: "",
  name: "",
  labelId: null,
  frameId: 1,
  time: 0,
});
const filtered = computed(() =>
  props.items.filter((item) =>
    item.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()),
  ),
);
/** 从列表复制到本地草稿，不直接修改宿主快照。 */
function handleEdit(item: ViewerObject) {
  Object.assign(draft, item);
}
/** 通用列表只验证身份和帧时间，标签及属性规则由真实面板负责。 */
function handleSave() {
  if (!props.editable) return;
  if (
    !draft.name.trim() ||
    !Number.isSafeInteger(draft.frameId) ||
    draft.frameId <= 0 ||
    !Number.isFinite(draft.time) ||
    draft.time < 0
  ) {
    message.warning(t("scenarioWorkbench.invalidObject"));
    return;
  }
  emit("upsert", {
    ...draft,
    id: draft.id || generateId(),
    name: draft.name.trim(),
  });
  Object.assign(draft, {
    id: "",
    name: "",
    labelId: null,
    time: draft.time,
  });
}
/** 危险确认捕获当前 ID，取消不触发运行时修改。 */
function handleRemove(item: ViewerObject) {
  Modal.confirm({
    title: t("scenarioWorkbench.deleteTitle"),
    content: t("scenarioWorkbench.deleteContent"),
    class: "app-delete-confirm",
    icon: createVNode(ExclamationCircleFilled, {
      style: { color: "var(--dm-error)" },
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    okType: "primary",
    okButtonProps: { danger: true },
    onOk: () => {
      if (props.editable) emit("remove", [item.id]);
    },
  });
}
</script>

<template>
  <section class="common-viewer flex-column pd-16 gap-12">
    <slot name="header"
      ><strong>{{ t("scenarioWorkbench.viewer") }}</strong
      ><span class="cv-hint font-sm">{{
        t("scenarioWorkbench.viewerHint")
      }}</span></slot
    >
    <slot name="toolbar" />
    <slot name="editor">
      <a-form layout="vertical" size="middle" class="cv-editor">
        <a-form-item :label="t('scenarioWorkbench.name')"
          ><a-input v-model:value="draft.name" :disabled="!editable"
        /></a-form-item>
        <div class="flex gap-12">
          <a-form-item :label="t('scenarioWorkbench.labelId')"
            ><a-input-number
              v-model:value="draft.labelId"
              :disabled="!editable"
              :min="1"
          /></a-form-item>
          <a-form-item :label="t('scenarioWorkbench.frameId')"
            ><a-input-number
              v-model:value="draft.frameId"
              :disabled="!editable"
              :min="1"
              :precision="0"
          /></a-form-item>
        </div>
        <a-form-item :label="t('scenarioWorkbench.time')"
          ><a-input-number
            v-model:value="draft.time"
            :disabled="!editable"
            :min="0"
            :step="0.1"
        /></a-form-item>
        <a-button :disabled="!editable" type="primary" @click="handleSave">{{
          t(draft.id ? "scenarioWorkbench.update" : "scenarioWorkbench.add")
        }}</a-button>
      </a-form>
    </slot>
    <a-input-search
      v-model:value="search"
      :placeholder="t('scenarioWorkbench.search')"
    />
    <div class="cv-list flex-1">
      <a-empty
        v-if="!filtered.length"
        :description="t('scenarioWorkbench.empty')"
      />
      <article
        v-for="item in filtered"
        :key="item.id"
        class="cv-row pd-8"
        :class="{ 'cv-row--active': item.id === activeId }"
      >
        <div>{{ item.name }} · {{ item.frameId }} · {{ item.time }} s</div>
        <div class="items-center gap-8">
          <a-button type="link" @click="emit('select', item.id)">{{
            t("scenarioWorkbench.select")
          }}</a-button>
          <a-button
            type="link"
            :disabled="!editable"
            @click="handleEdit(item)"
            >{{ t("scenarioWorkbench.edit") }}</a-button
          >
          <a-button
            type="link"
            danger
            :disabled="!editable"
            @click="handleRemove(item)"
            >{{ t("scenarioWorkbench.remove") }}</a-button
          >
        </div>
      </article>
    </div>
    <slot :items="items" :active-id="activeId" />
  </section>
</template>

<style scoped>
.common-viewer {
  height: 100%;
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  overflow-y: auto;
}
.cv-hint {
  color: var(--dm-text-3);
}
.cv-list {
  overflow-y: auto;
  min-height: 100px;
}
.cv-row {
  border-bottom: 1px solid var(--dm-border);
  overflow-wrap: anywhere;
}
.cv-row--active {
  background: var(--dm-primary-bg);
}

.cv-editor :deep(.ant-form-item) {
  margin-bottom: 8px;
}
</style>
