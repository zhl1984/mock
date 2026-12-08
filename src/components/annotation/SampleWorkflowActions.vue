<script setup lang="ts">
import { computed } from "vue";
import {
  CheckCircleOutlined,
  EditOutlined,
  RedoOutlined,
  RollbackOutlined,
  SaveOutlined,
  SendOutlined,
  UndoOutlined,
} from "@ant-design/icons-vue";
import { isSampleComplete, type SampleCompletion } from "./sampleWorkflow";

const props = defineProps<{
  reviewMode: boolean;
  completion: SampleCompletion;
  disabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  labels?: Partial<Record<"edit" | "undo" | "redo" | "save" | "submit" | "reject" | "pass", string>>;
}>();

const buttons = {
  edit: { icon: EditOutlined, label: "编辑" },
  undo: { icon: UndoOutlined, label: "撤回" },
  redo: { icon: RedoOutlined, label: "恢复" },
  save: { icon: SaveOutlined, label: "保存" },
  submit: { icon: SendOutlined, label: "提交" },
  reject: { icon: RollbackOutlined, label: "驳回" },
  pass: { icon: CheckCircleOutlined, label: "通过" },
};
type Action = keyof typeof buttons;
const emit = defineEmits<(event: Action) => void>();

const actions = computed<Action[]>(() => {
  if (isSampleComplete(props.reviewMode, props.completion)) return ["edit"];
  return props.reviewMode ? ["reject", "pass"] : ["undo", "redo", "save", "submit"];
});
const disabledActions = computed(() => ({ undo: !props.canUndo, redo: !props.canRedo }));
</script>

<template>
  <button
    v-for="action in actions"
    :key="action"
    type="button"
    class="iaw-header-icon"
    :disabled="disabled || ((action === 'undo' || action === 'redo') && disabledActions[action])"
    :aria-label="labels?.[action] ?? buttons[action].label"
    :title="labels?.[action] ?? buttons[action].label"
    @click="emit(action)"
  >
    <component :is="buttons[action].icon" />
  </button>
</template>
