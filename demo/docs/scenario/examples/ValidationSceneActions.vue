<script setup lang="ts">
import { generateId } from "@/utils/id";
import { computed, h, onBeforeUnmount, ref } from "vue";
import { Modal } from "ant-design-vue";
import { ExclamationCircleFilled } from "@ant-design/icons-vue";
import type { Annotation, PanelType } from "./sdk";
import { useValidationDraft } from "./useValidationDraft";

const props = defineProps<{ disabled: boolean }>();
const annotations = defineModel<Annotation[]>("annotations", {
  required: true,
});
const selected = defineModel<string>("selected", { required: true });
const emit = defineEmits<{
  sync: [
    payload: {
      action: string;
      annotation?: Annotation;
      annotations: Annotation[];
    },
  ];
  theme: [];
  collect: [purpose: string];
  panel: [platform: PanelType];
  review: [result: "APPROVED" | "REJECTED"];
}>();
const editing = ref(false);
const editId = ref("");
const name = ref("");
const label = ref("车辆");
const note = ref("");
useValidationDraft("annotation-editor", { editing, editId, name, label, note });
let confirmation: ReturnType<typeof Modal.confirm> | undefined;
// 确认框由静态 API 创建，离页需要主动销毁，避免保留失效操作入口。
onBeforeUnmount(() => confirmation?.destroy());
const saveDisabled = computed(
  () => props.disabled || !name.value.trim() || !label.value.trim(),
);
// 展示信息单独派生，不向 SDK 发送页面专属字段。
const rows = computed(() =>
  annotations.value.map((item) => ({
    item,
    visibilityDisplay: item.visible ? "隐藏" : "显示",
    rowClass: { "vsa-item--active": selected.value === item.annotationId },
  })),
);

/** 所有标注动作附带同一份最新快照，便于真实面板重建状态。 */
function sync(
  action: string,
  annotation?: Annotation,
  snapshot = annotations.value,
) {
  emit("sync", {
    action,
    ...(annotation ? { annotation } : {}),
    annotations: snapshot,
  });
}

/** 场景选中与平台回传选中共用 selected，点击后广播激活快照。 */
function handleActivate(item: Annotation) {
  selected.value = item.annotationId;
  sync("active", item);
}

/** 显隐是 update 动作，通过整体替换列表同步本地视图。 */
function handleVisibility(item: Annotation) {
  const updated = { ...item, visible: !item.visible };
  const snapshot = annotations.value.map((entry) =>
    entry.annotationId === item.annotationId ? updated : entry,
  );
  annotations.value = snapshot;
  sync("update", updated, snapshot);
}

/** 编辑只填充草稿，确认之前不触发任何通信。 */
function handleEdit(item?: Annotation) {
  editId.value = item?.annotationId ?? "";
  name.value = item?.name ?? "新标注";
  label.value = item?.label ?? "车辆";
  note.value = item?.note ?? "";
  editing.value = true;
}

/** 保留编辑对象原来的显隐状态，新建 ID 仅供本次验证会话使用。 */
function handleSave() {
  if (saveDisabled.value) return;
  const existing = annotations.value.find(
    (item) => item.annotationId === editId.value,
  );
  // 编辑期间平台可能删除该标注，不将过期编辑草稿当作新对象重新创建。
  if (editId.value && !existing) {
    editing.value = false;
    return;
  }
  const item: Annotation = {
    annotationId: existing?.annotationId ?? generateId(),
    name: name.value.trim(),
    label: label.value.trim(),
    note: note.value,
    visible: existing?.visible ?? true,
  };
  const snapshot = existing
    ? annotations.value.map((entry) =>
        entry.annotationId === item.annotationId ? item : entry,
      )
    : [...annotations.value, item];
  // v-model 的 props 更新要等下一次渲染，投递时直接使用新快照。
  annotations.value = snapshot;
  sync(existing ? "update" : "add", item, snapshot);
  editing.value = false;
}

/** 删除确认仅影响验证数据；收集期间或目标已删除时不再重复投递。 */
function handleRemove(item: Annotation) {
  confirmation?.destroy();
  confirmation = Modal.confirm({
    title: "确认删除该验证标注？",
    content: `将移除“${item.name}”并向面板发送删除快照。`,
    class: "app-delete-confirm",
    icon: h(ExclamationCircleFilled, {
      style: { color: "var(--vp-c-danger-1)" },
    }),
    cancelText: "取消",
    okText: "确认",
    okType: "primary",
    okButtonProps: { danger: true },
    onOk() {
      if (props.disabled) return;
      // 确认期间平台可能更新或移除对象，始终读取当前快照。
      const removed = annotations.value.find(
        (entry) => entry.annotationId === item.annotationId,
      );
      if (!removed) return;
      const snapshot = annotations.value.filter(
        (entry) => entry.annotationId !== item.annotationId,
      );
      annotations.value = snapshot;
      if (selected.value === item.annotationId) selected.value = "";
      sync("delete", removed, snapshot);
    },
  });
}
</script>

<template>
  <section class="validation-scene-actions">
    <a-space wrap>
      <a-button :disabled="disabled" @click="emit('theme')">切换主题</a-button>
      <a-button :disabled="disabled" @click="emit('review', 'APPROVED')"
        >通过质检</a-button
      >
      <a-button :disabled="disabled" @click="emit('review', 'REJECTED')"
        >驳回质检</a-button
      >
      <a-button :disabled="disabled" @click="handleEdit()">新建标注</a-button>
      <a-button :disabled="disabled" @click="sync('sync')">全量同步</a-button>
      <a-button
        :disabled="disabled"
        @click="emit('collect', 'annotation-draft')"
        >暂存收集</a-button
      >
      <a-button
        :disabled="disabled"
        @click="emit('collect', 'annotation-submit')"
        >提交收集</a-button
      >
      <a-button :disabled="disabled" @click="emit('panel', 'qc')"
        >质检面板</a-button
      >
      <a-button :disabled="disabled" @click="emit('panel', 'qc-history')"
        >质检历史</a-button
      >
      <a-button :disabled="disabled" @click="emit('collect', 'quality-submit')"
        >质检收集</a-button
      >
    </a-space>
    <p class="vsa-note">
      主题、标注操作及收集广播全部已加载面板；审核仅预览参数。质检面板按钮增加待填写
      URL 的卡片。
    </p>
    <strong>场景标注 · {{ annotations.length }}</strong>
    <a-empty v-if="!annotations.length" description="暂无标注" />
    <article
      v-for="row in rows"
      :key="row.item.annotationId"
      class="vsa-item"
      :class="row.rowClass"
    >
      <a-button
        type="link"
        :disabled="disabled"
        @click="handleActivate(row.item)"
        >{{ row.item.name }}</a-button
      >
      <a-tag>{{ row.item.label }}</a-tag>
      <a-space wrap size="small">
        <a-button :disabled="disabled" @click="handleVisibility(row.item)">{{
          row.visibilityDisplay
        }}</a-button>
        <a-button :disabled="disabled" @click="handleEdit(row.item)"
          >编辑</a-button
        >
        <a-button danger :disabled="disabled" @click="handleRemove(row.item)"
          >删除</a-button
        >
      </a-space>
    </article>
    <a-form v-if="editing" class="vsa-editor" layout="vertical" size="middle">
      <a-form-item label="名称" required
        ><a-input v-model:value="name" :disabled="disabled"
      /></a-form-item>
      <a-form-item label="标签" required
        ><a-input v-model:value="label" :disabled="disabled"
      /></a-form-item>
      <a-form-item label="备注"
        ><a-textarea
          v-model:value="note"
          :disabled="disabled"
          :auto-size="{ minRows: 1, maxRows: 3 }"
      /></a-form-item>
      <a-space
        ><a-button :disabled="disabled" @click="editing = false">取消</a-button
        ><a-button type="primary" :disabled="saveDisabled" @click="handleSave"
          >确认标注</a-button
        ></a-space
      >
    </a-form>
  </section>
</template>

<style scoped>
.validation-scene-actions {
  min-width: 0;
}
.vsa-note {
  color: var(--vp-c-text-2);
}
.vsa-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px;
  margin-top: 8px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
}
.vsa-item--active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}
.vsa-editor {
  margin-top: 16px;
}
</style>
