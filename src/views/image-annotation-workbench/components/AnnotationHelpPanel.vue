<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Modal, Input, Empty } from "ant-design-vue";
import { CloseCircleOutlined, SearchOutlined } from "@ant-design/icons-vue";
import "@/styles/components/designer-modal.less";

const props = defineProps<{
  open: boolean;
  light: boolean;
  medical?: boolean;
  laneLine?: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const keyword = ref("");
type Shortcut = { id: string; keys: string[][] };
type Group = { id: string; shortcuts: Shortcut[] };
// 分组顺序、键位及双列阅读顺序沿用参考面板，不在此注册快捷键。
const groups: Group[] = [
  {
    id: "data",
    shortcuts: [
      { id: "previous", keys: [["Page Up"]] },
      { id: "next", keys: [["Page Down"]] },
    ],
  },
  {
    id: "actions",
    shortcuts: [
      { id: "save", keys: [["Ctrl/⌘", "S"]] },
      { id: "copy", keys: [["Ctrl/⌘", "C"]] },
      { id: "paste", keys: [["Ctrl/⌘", "V"]] },
      { id: "delete", keys: [["Backspace"], ["Delete"]] },
      { id: "finish", keys: [["Space"], ["Enter"]] },
      { id: "move", keys: [["Ctrl/⌘", "Shift", "↑↓←→"]] },
      { id: "undo", keys: [["Ctrl/⌘", "Z"]] },
      { id: "redo", keys: [["Ctrl/⌘", "Shift", "Z"]] },
    ],
  },
  {
    id: "laneLine",
    shortcuts: [
      { id: "reversePolyline", keys: [["Shift", "clickPolyline"]] },
      { id: "insertVertex", keys: [["doubleClickSelectedEdge"]] },
    ],
  },
  {
    id: "tools",
    shortcuts: [
      { id: "selection", keys: [["1"]] },
      { id: "rectangle", keys: [["2"]] },
      { id: "polygon", keys: [["3"]] },
      { id: "polyline", keys: [["4"]] },
      { id: "cuboid", keys: [["5"]] },
      { id: "skeleton", keys: [["6"]] },
      { id: "point", keys: [["7"]] },
    ],
  },
  {
    id: "image",
    shortcuts: [
      { id: "zoom", keys: [["wheel"]] },
      { id: "drag", keys: [["rightClick"]] },
    ],
  },
  {
    id: "other",
    shortcuts: [
      { id: "toggleLabels", keys: [["M"]] },
      { id: "onlySelected", keys: [["N"]] },
      { id: "toggleObjectDetail", keys: [["B"]] },
      { id: "cancel", keys: [["Esc"]] },
      { id: "measure", keys: [["Y"]] },
    ],
  },
];

/** 鼠标动作翻译为中文，标准按键名保留键帽惯用写法。 */
function keyLabel(key: string): string {
  return key === "wheel" ||
    key === "rightClick" ||
    key === "clickPolyline" ||
    key === "doubleClickSelectedEdge"
    ? t(`imageAnnotationHelp.keys.${key}`)
    : key;
}

// 搜索只派生展示数据，不修改完整的快捷键列表。
const visibleGroups = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase();
  // 医疗只展示已实现的三种入口与编辑动作，测量不借用2D的多边形键位说明。
  const supported = new Set([
    "previous",
    "next",
    "save",
    "delete",
    "undo",
    "redo",
    "selection",
    "rectangle",
    "drag",
    "cancel",
    "toggleLabels",
    "medicalMeasurement",
    "medicalFinish",
  ]);
  // 医疗图像导航使用独立提示，避免仍显示2D的右键平移和滚轮缩放。
  const medicalGroups: Group[] = groups.map((group) =>
    group.id === "image"
      ? {
          ...group,
          shortcuts: [
            { id: "drag", keys: [[t("medicalWorkbench.panGesture")]] },
            { id: "zoom", keys: [[t("medicalWorkbench.zoomGesture")]] },
            { id: "slice", keys: [[t("medicalWorkbench.sliceGesture")]] },
          ],
        }
      : group.id === "tools"
        ? {
            ...group,
            shortcuts: [
              ...group.shortcuts,
              { id: "medicalMeasurement", keys: [["3"]] },
            ],
          }
        : group.id === "actions"
          ? {
              ...group,
              shortcuts: [
                ...group.shortcuts,
                { id: "medicalFinish", keys: [["Enter"]] },
              ],
            }
          : group,
  );
  supported.add("zoom");
  supported.add("slice");
  return (props.medical ? medicalGroups : groups)
    .filter((group) => props.laneLine || group.id !== "laneLine")
    .filter((group) => !props.laneLine || group.id !== "tools")
    .map((group) => ({
      id: group.id,
      title: t(`imageAnnotationHelp.groups.${group.id}`),
      shortcuts: group.shortcuts
        .filter((shortcut) => !props.medical || supported.has(shortcut.id))
        .filter(
          (shortcut) =>
            !props.laneLine ||
            (shortcut.id !== "move" && shortcut.id !== "measure"),
        )
        .map((shortcut) => ({
          ...shortcut,
          label:
            (
              {
                slice: t("medicalWorkbench.slice"),
                medicalMeasurement: t("medicalWorkbench.measurement.title"),
                medicalFinish: t("medicalWorkbench.measurement.finish"),
              } as Record<string, string>
            )[shortcut.id] ?? t(`imageAnnotationHelp.actions.${shortcut.id}`),
          keys: shortcut.keys.map((keys) => keys.map(keyLabel)),
        }))
        .filter((shortcut) =>
          `${shortcut.label} ${shortcut.keys.flat().join(" ")}`
            .toLocaleLowerCase()
            .includes(query),
        ),
    }))
    .filter((group) => group.shortcuts.length > 0);
});
// 再次打开从完整列表开始，避免上次筛选让内容看似缺失。
watch(
  () => props.open,
  (open) => {
    if (open) keyword.value = "";
  },
);

/** 由父组件统一关闭，以保持按钮及弹窗状态同步。 */
function handleClose(): void {
  emit("close");
}
</script>

<template>
  <div class="annotation-help-panel" :class="{ 'ahp--light': light }">
    <Modal
      :open="open"
      :title="t('imageAnnotationHelp.title')"
      :width="1000"
      :footer="null"
      :get-container="false"
      :wrap-class-name="
        light
          ? 'designer-modal designer-modal--2d designer-modal--light'
          : 'designer-modal designer-modal--2d'
      "
      centered
      destroy-on-close
      @cancel="handleClose"
    >
      <template #closeIcon
        ><CloseCircleOutlined :aria-label="t('imageAnnotationHelp.close')"
      /></template>
      <div class="ahp-search-row">
        <Input
          v-model:value="keyword"
          class="ahp-search font-base"
          :aria-label="t('imageAnnotationHelp.search')"
          :placeholder="t('imageAnnotationHelp.search')"
          allow-clear
        >
          <template #suffix><SearchOutlined /></template>
        </Input>
      </div>
      <div class="ahp-content">
        <section
          v-for="group in visibleGroups"
          :key="group.id"
          class="ahp-group"
        >
          <h3 class="ahp-group-title font-md">{{ group.title }}</h3>
          <div class="ahp-grid">
            <div
              v-for="shortcut in group.shortcuts"
              :key="shortcut.id"
              class="ahp-shortcut font-base"
            >
              <span class="ahp-label">{{ shortcut.label }}</span>
              <span class="ahp-combinations font-xs">
                <template
                  v-for="(keys, combinationIndex) in shortcut.keys"
                  :key="combinationIndex"
                >
                  <span v-if="combinationIndex" class="ahp-separator">{{
                    t("imageAnnotationHelp.or")
                  }}</span>
                  <span class="ahp-combination">
                    <template v-for="(key, keyIndex) in keys" :key="keyIndex">
                      <span v-if="keyIndex" class="ahp-separator">+</span>
                      <kbd class="ahp-key">{{ key }}</kbd>
                    </template>
                  </span>
                </template>
              </span>
            </div>
          </div>
        </section>
        <Empty
          v-if="!visibleGroups.length"
          :description="t('imageAnnotationHelp.empty')"
        />
      </div>
    </Modal>
  </div>
</template>

<style scoped>
/* 浮层跟随2D主题，避免受管理端全局主题影响。 */
.annotation-help-panel {
  color-scheme: dark;
  font-weight: 400;
  --ahp-bg: #0f1726;
  --ahp-row: #111c2d;
  --ahp-key: #14243a;
  --ahp-border: #2a405d;
  --ahp-text: #dce6f5;
  --ahp-muted: #8798b1;
}
.ahp--light {
  color-scheme: light;
  --ahp-bg: #fff;
  --ahp-row: #f5f5f5;
  --ahp-key: #fff;
  --ahp-border: #d9d9d9;
  --ahp-text: #1f1f1f;
  --ahp-muted: #8c8c8c;
}
/* 标题固定，只有下方帮助列表滚动，搜索始终可见。 */
.annotation-help-panel :deep(.ant-modal) {
  max-width: calc(100vw - 48px);
  padding-bottom: 0;
}
.annotation-help-panel :deep(.ant-modal-content) {
  padding: 0;
  overflow: hidden;
  border-radius: 8px;
  background: var(--ahp-bg);
  color: var(--ahp-text);
}
.annotation-help-panel :deep(.ant-modal-header) {
  padding: 16px 12px 16px 12px;
  margin: 0;
  border-bottom: 1px solid var(--ahp-border);
  background: transparent;
}
.annotation-help-panel :deep(.ant-modal-title),
.annotation-help-panel :deep(.ant-modal-close) {
  color: var(--ahp-text);
}
.annotation-help-panel :deep(.ant-modal-body) {
  padding: 24px 12px 24px 12px;
}
.ahp-search-row {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 16px;
}
.ahp-search {
  width: 316px;
  max-width: 100%;
}
.annotation-help-panel :deep(.ant-input-affix-wrapper),
.annotation-help-panel :deep(.ant-input) {
  background: var(--ahp-bg);
  color: var(--ahp-text);
  border-color: var(--ahp-border);
}
.annotation-help-panel :deep(.ant-input::placeholder),
.annotation-help-panel :deep(.ant-input-clear-icon),
.annotation-help-panel :deep(.ant-input-suffix),
.annotation-help-panel :deep(.ant-empty-description) {
  color: var(--ahp-muted);
}
/* 使用系统蓝作为交互色，其余保持中性灰。 */
.annotation-help-panel :deep(.ant-input-affix-wrapper-focused),
.annotation-help-panel :deep(.ant-input-affix-wrapper:hover) {
  border-color: var(--dm-primary);
}
.ahp-content {
  max-height: calc(90vh - 170px);
  overflow-y: auto;
  scrollbar-width: none;
  padding-right: 0;
}
.ahp-content::-webkit-scrollbar {
  display: none;
}
.ahp-group + .ahp-group {
  margin-top: 24px;
}
.ahp-group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  color: var(--ahp-text);
  font-weight: 500;
}
.ahp-group-title::after {
  content: "";
  height: 1px;
  flex: 1;
  background: var(--ahp-border);
}
.ahp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 48px;
  padding-left: 16px;
}
.ahp-shortcut {
  display: flex;
  min-height: 45px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--ahp-row);
}
.ahp-label {
  overflow-wrap: anywhere;
}
.ahp-combinations,
.ahp-combination {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.ahp-combinations {
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.ahp-key {
  display: inline-flex;
  min-width: 28px;
  min-height: 25px;
  align-items: center;
  justify-content: center;
  padding: 2px 8px;
  border: 1px solid var(--ahp-border);
  border-radius: 3px;
  background: var(--ahp-key);
  color: var(--ahp-text);
  font: inherit;
  white-space: nowrap;
}
.ahp-separator {
  color: var(--ahp-muted);
}
/* 窄屏优先保证操作名及组合键完整可读。 */
@media (max-width: 760px) {
  .ahp-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    padding-left: 0;
  }
  .ahp-content {
    padding-right: 0;
  }
}
</style>
