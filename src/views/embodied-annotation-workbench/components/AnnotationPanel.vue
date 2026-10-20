<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { LeftOutlined, RightOutlined } from "@ant-design/icons-vue";
import type {
  ActionSegment,
  TargetObject,
  InteractionEvent,
  QualityIssue,
} from "@/api/embodied-annotation-workbench/types";
import ActionProperties from "./ActionProperties.vue";
import TargetProperties from "./TargetProperties.vue";
import EventProperties from "./EventProperties.vue";
import QualityPanel from "./QualityPanel.vue";
const props = defineProps<{
  action?: ActionSegment;
  targets: TargetObject[];
  targetId?: string;
  currentMs: number;
  fps: number;
  durationMs: number;
  issues: QualityIssue[];
  activeTab: string;
  collapsed: boolean;
  locked: boolean;
}>();
const emit = defineEmits<{
  toggle: [];
  tab: [key: string];
  update: [patch: Partial<ActionSegment>];
  targetSelect: [id: string];
  targetUpdate: [id: string, patch: Partial<TargetObject>];
  targetAdd: [];
  eventAdd: [];
  eventUpdate: [id: string, patch: Partial<InteractionEvent>];
  eventRemove: [id: string];
  seek: [ms: number];
  locate: [frame: number];
  resolve: [id: string];
  quality: [];
}>();
const { t } = useI18n();
const statusColor = computed(() =>
  props.action?.status === "已完成" || props.action?.status === "已保存"
    ? "success"
    : "warning",
);
/** 面板标签值只接受工作台公开的四个属性页。 */
function handleTab(key: string | number) {
  if (["action", "target", "events", "quality"].includes(String(key)))
    emit("tab", String(key));
}
/** 折叠后由父级释放右侧列宽。 */
function handleToggle() {
  emit("toggle");
}
/** 动作、目标与事件修改通过具名事件提交，子面板不修改 props。 */
function handleUpdate(patch: Partial<ActionSegment>) {
  emit("update", patch);
}
/** 选择当前动作已关联的目标。 */
function handleTargetSelect(id: string) {
  emit("targetSelect", id);
}
/** 将目标补丁转交草稿模型。 */
function handleTargetUpdate(id: string, patch: Partial<TargetObject>) {
  emit("targetUpdate", id, patch);
}
/** 新建目标同时关联当前动作。 */
function handleTargetAdd() {
  emit("targetAdd");
}
/** 新事件使用当前时间。 */
function handleEventAdd() {
  emit("eventAdd");
}
/** 事件补丁仅更新当前动作。 */
function handleEventUpdate(id: string, patch: Partial<InteractionEvent>) {
  emit("eventUpdate", id, patch);
}
/** 删除动作内事件。 */
function handleEventRemove(id: string) {
  emit("eventRemove", id);
}
/** 关键帧定位使用毫秒。 */
function handleSeek(ms: number) {
  emit("seek", ms);
}
/** 质量问题定位使用视频帧。 */
function handleLocate(frame: number) {
  emit("locate", frame);
}
/** 仅确认人工问题，动态校验须通过字段修复。 */
function handleResolve(id: string) {
  emit("resolve", id);
}
/** 打开完整质检抽屉。 */
function handleQuality() {
  emit("quality");
}
</script>
<template>
  <aside class="annotation-panel flex flex-column">
    <div v-if="collapsed" class="flex-center pd-y-8">
      <a-button
        type="text"
        :aria-label="t('embodiedWorkbench.expand')"
        @click="handleToggle"
      >
        <template #icon><LeftOutlined /></template>
      </a-button>
    </div>
    <template v-else
      ><div class="anp-heading flex-between pd-x-20 gap-6">
        <span class="items-center gap-8"
          ><strong class="font-md">{{
            t("embodiedWorkbench.annotation")
          }}</strong>
          <a-tag v-if="action" :color="statusColor"
            >{{ action.code }} · {{ action.status }}</a-tag
          ></span
        ><a-button
          type="text"
          :aria-label="t('embodiedWorkbench.collapse')"
          @click="handleToggle"
          ><template #icon><RightOutlined /></template
        ></a-button>
      </div>
      <a-tabs
        :active-key="activeTab"
        :animated="false"
        class="anp-tabs"
        @change="handleTab"
      >
        <a-tab-pane key="action" :tab="t('embodiedWorkbench.actionTab')"
          ><ActionProperties
            v-if="action"
            :action="action"
            :duration-ms="durationMs"
            :locked="locked"
            @update="handleUpdate" /><a-empty
            v-else
            :description="t('embodiedWorkbench.noAction')"
        /></a-tab-pane>
        <a-tab-pane key="target" :tab="t('embodiedWorkbench.targetTab')"
          ><TargetProperties
            v-if="action"
            :targets="targets"
            :target-id="targetId"
            :current-ms="currentMs"
            :fps="fps"
            :locked="locked"
            @select="handleTargetSelect"
            @update="handleTargetUpdate"
            @add="handleTargetAdd"
            @seek="handleSeek" /><a-empty
            v-else
            :description="t('embodiedWorkbench.noAction')"
        /></a-tab-pane>
        <a-tab-pane key="events" :tab="t('embodiedWorkbench.eventsTab')"
          ><EventProperties
            v-if="action"
            :events="action.events"
            :targets="targets"
            :locked="locked"
            @add="handleEventAdd"
            @update="handleEventUpdate"
            @remove="handleEventRemove"
            @seek="handleSeek" /><a-empty
            v-else
            :description="t('embodiedWorkbench.noAction')"
        /></a-tab-pane>
        <a-tab-pane key="quality"
          ><template #tab
            ><span class="items-center gap-4">
              {{ t("embodiedWorkbench.qualityTab") }}
              <a-badge :count="issues.length" size="small" /></span></template
          ><QualityPanel
            :issues="issues"
            :locked="locked"
            @seek="handleLocate"
            @resolve="handleResolve"
            @open="handleQuality"
        /></a-tab-pane>
      </a-tabs>
    </template>
  </aside>
</template>
<style scoped>
.annotation-panel {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.anp-heading {
  flex: 0 0 50px;
  border-bottom: 1px solid var(--dm-border-2);
}
.anp-heading strong {
  font-weight: 600;
}
.anp-tabs {
  flex: 1;
  min-height: 0;
}
.anp-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
  padding-inline: 20px;
  flex-shrink: 0;
}
.anp-tabs :deep(.ant-tabs-tab) {
  padding: 12px 0;
  font-size: inherit;
}
.anp-tabs :deep(.ant-tabs-tab + .ant-tabs-tab) {
  margin-left: 16px;
}
.anp-tabs :deep(.ant-tabs-content-holder) {
  overflow-y: auto;
  padding: 20px;
}
</style>
