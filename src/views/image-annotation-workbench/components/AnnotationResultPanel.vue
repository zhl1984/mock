<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  CloseOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  CaretDownOutlined,
  CaretRightOutlined,
  FilterOutlined,
  MessageOutlined,
  ScanOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import type { ImageAnnotationComment, ImageAnnotationResult } from "../types";
import { createInitialImageAnnotationComments } from "../mock-data";
import AnnotationDetailPanel from "./AnnotationDetailPanel.vue";

const props = defineProps<{
  results: ImageAnnotationResult[];
  comments?: ImageAnnotationComment[];
  isQualityMode?: boolean;
  selectedResultId?: string;
}>();
const emit = defineEmits<{
  select: [resultId: string];
  panelOpenChange: [open: boolean];
  qualityComment: [resultId: string];
  visibilityChange: [resultId: string];
  groupVisibilityChange: [label: string];
  updateResult: [patch: Partial<ImageAnnotationResult>];
}>();
const activeTab = ref<"results" | "comments">("results");
const panelOpen = ref(true);
// 属性面板的显隐独立于对象选择，关闭后仍可继续操作当前对象。
const detailOpen = ref(true);
const keyword = ref("");
// 样本恢复和新增批注会整体替换父级数组；显式空数组不能回落到预置批注。
const commentItems = computed(
  () => props.comments ?? createInitialImageAnnotationComments(),
);
const expandedLabels = ref<Record<string, boolean>>({});
const globalTagsExpanded = ref(false);
const panelRoot = ref<HTMLElement>();
const activeContentTitle = computed(() =>
  activeTab.value === "results" ? "标注对象" : "质检批注",
);
const labels = computed(() => [
  ...new Set(
    props.results
      .filter((result) => !result.isGlobalTag)
      .map((result) => result.label),
  ),
]);
const globalTags = computed(() =>
  props.results.filter((result) => result.isGlobalTag),
);
const filteredResults = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLowerCase();
  return props.results.filter((result) => {
    return (
      !normalizedKeyword ||
      result.label.toLowerCase().includes(normalizedKeyword)
    );
  });
});
const groupedResults = computed(() =>
  labels.value
    .map((label) => ({
      label,
      results: filteredResults.value.filter((result) => result.label === label),
    }))
    .filter((group) => group.results.length),
);
const selectedResult = computed(() =>
  props.results.find((result) => result.id === props.selectedResultId),
);
// 选择不同对象时打开属性；同一对象切帧更新数据时保留关闭状态。
watch(
  () => props.selectedResultId,
  (resultId) => {
    if (resultId) detailOpen.value = true;
  },
);
const labelOptions = computed(() => [
  ...new Set(["车辆", "行人", "交通标志", "全局标签", ...labels.value]),
]);
const filteredComments = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLowerCase();
  return commentItems.value.filter(
    (comment) =>
      !normalizedKeyword ||
      comment.labelName.toLowerCase().includes(normalizedKeyword) ||
      comment.reason.toLowerCase().includes(normalizedKeyword),
  );
});

/** 切换右侧竖向页签，批注首期仅提供明确的空状态。 */
function handleTabChange(tab: "results" | "comments"): void {
  activeTab.value = tab;
  panelOpen.value = true;
  emit("panelOpenChange", true);
}
/** 供质检工具栏直接打开质检批注内容区。 */
function openComments(): void {
  handleTabChange("comments");
}
/** 打开并聚焦指定对象，保证画布选择与新建结果在列表和详情中同步。 */
async function focusResult(result: ImageAnnotationResult): Promise<void> {
  detailOpen.value = true;
  keyword.value = "";
  if (result.isGlobalTag) {
    globalTagsExpanded.value = true;
  } else {
    expandedLabels.value = { ...expandedLabels.value, [result.label]: true };
  }
  handleTabChange("results");
  await nextTick();
  const resultButton = [
    ...(panelRoot.value?.querySelectorAll<HTMLElement>("[data-result-id]") ??
      []),
  ].find((element) => element.dataset.resultId === result.id);
  resultButton?.focus({ preventScroll: true });
  resultButton?.scrollIntoView?.({ block: "nearest" });
}
/** 关闭内容面板时同步清除详情，避免关闭后仍有悬空详情区。 */
function handlePanelClose(): void {
  panelOpen.value = false;
  emit("panelOpenChange", false);
  emit("select", "");
}
/** 仅隐藏对象属性及占位，保留画布、列表和时间轴的对象选择。 */
function handlePanelCloseDetail(): void {
  detailOpen.value = false;
}
/** 标签分组默认展开，用户折叠状态只保留在当前工作台会话。 */
function isGroupExpanded(label: string): boolean {
  return expandedLabels.value[label] !== false;
}
/** 分组图标反映该标签下是否仍有可见对象。 */
function isGroupVisible(label: string): boolean {
  return props.results.some(
    (result) => result.label === label && result.visible,
  );
}
/** 切换单个标签分组的展开状态，不改变其中对象数据。 */
function handleGroupToggle(label: string): void {
  expandedLabels.value = {
    ...expandedLabels.value,
    [label]: !isGroupExpanded(label),
  };
}
/** 切换底部全局标签组，默认折叠以减少对普通标注结果的干扰。 */
function handleGlobalTagsToggle(): void {
  globalTagsExpanded.value = !globalTagsExpanded.value;
}
/** 重选同一对象也重新打开属性，选中状态仍由父级同步。 */
function handleSelect(resultId: string): void {
  detailOpen.value = true;
  emit("select", resultId);
}
/** 点击可见图标只切换当前对象，避免改变其余标注的展示状态。 */
function handleVisibilityChange(event: MouseEvent, resultId: string): void {
  event.stopPropagation();
  emit("visibilityChange", resultId);
}
/** 批量切换分组下所有对象的可见状态。 */
function handleGroupVisibilityChange(label: string): void {
  emit("groupVisibilityChange", label);
}
/** 将详情面板中的字段变更交由工作台统一写入当前对象。 */
function handleResultUpdate(patch: Partial<ImageAnnotationResult>): void {
  emit("updateResult", patch);
}
/** 从对象属性底部按钮打开当前选中对象的质检批注弹窗。 */
function handleQualityCommentOpen(): void {
  if (!props.selectedResultId) return;
  emit("qualityComment", props.selectedResultId);
}
defineExpose({ focusResult, openComments });
</script>

<template>
  <aside
    ref="panelRoot"
    class="annotation-result-panel"
    :class="{ 'annotation-result-panel--closed': !panelOpen }"
    aria-label="标注对象面板"
  >
    <div
      v-if="selectedResult && panelOpen && detailOpen"
      class="arp-detail-slot"
    >
      <AnnotationDetailPanel
        :result="selectedResult"
        :label-options="labelOptions"
        :is-global-tag="selectedResult.isGlobalTag"
        :show-quality-comment-action="props.isQualityMode"
        @close="handlePanelCloseDetail"
        @quality-comment="handleQualityCommentOpen"
        @update="handleResultUpdate"
      />
    </div>
    <div v-if="panelOpen" class="arp-content">
      <header class="arp-header">
        <strong>{{ activeContentTitle }}</strong>
        <button
          type="button"
          class="arp-close-button"
          aria-label="关闭标注对象面板"
          title="关闭"
          @click="handlePanelClose"
        >
          <CloseOutlined />
        </button>
      </header>
      <div class="arp-search-row">
        <div class="arp-search">
          <SearchOutlined /><input
            v-model="keyword"
            :aria-label="activeTab === 'results' ? '搜索标签名称' : '搜索批注'"
            :placeholder="
              activeTab === 'results' ? '请输入对象名称' : '搜索批注'
            "
          />
        </div>
        <button
          type="button"
          class="arp-filter-button"
          aria-label="筛选"
          title="筛选（暂未开放）"
        >
          <FilterOutlined />
        </button>
      </div>
      <template v-if="activeTab === 'results'">
        <div class="arp-list">
          <div v-if="groupedResults.length" class="arp-groups-scroll">
            <section
              v-for="group in groupedResults"
              :key="group.label"
              class="arp-group"
            >
              <h3>
                <span class="arp-group-dot" />{{ group.label }}
                <em>({{ group.results.length }})</em>
                <button
                  type="button"
                  class="arp-group-eye"
                  :aria-label="`${group.label}可见性`"
                  title="切换分组可见性"
                  @click="handleGroupVisibilityChange(group.label)"
                >
                  <EyeOutlined v-if="isGroupVisible(group.label)" />
                  <EyeInvisibleOutlined v-else />
                </button>
                <button
                  type="button"
                  class="arp-group-toggle"
                  :aria-label="`${group.label}${isGroupExpanded(group.label) ? '折叠' : '展开'}`"
                  @click="handleGroupToggle(group.label)"
                >
                  <CaretDownOutlined
                    v-if="isGroupExpanded(group.label)"
                  /><CaretRightOutlined v-else />
                </button>
              </h3>
              <template v-if="isGroupExpanded(group.label)">
                <button
                  v-for="result in group.results"
                  :key="result.id"
                  type="button"
                  class="arp-result"
                  :data-result-id="result.id"
                  :class="{
                    'arp-result--selected': result.id === selectedResultId,
                  }"
                  @click="handleSelect(result.id)"
                >
                  <span class="arp-result-index">{{ result.order }}</span
                  ><span class="arp-result-name"
                    >{{ result.label }}{{ result.order }}</span
                  ><span
                    class="arp-result-source"
                    :class="{
                      'arp-result-source--ai': result.isAiSuggestion,
                      'arp-result-source--manual': !result.isAiSuggestion,
                    }"
                    >{{ result.isAiSuggestion ? "AI" : "人工" }}</span
                  >
                  <EyeOutlined
                    v-if="result.visible"
                    class="arp-visible"
                    @click="handleVisibilityChange($event, result.id)"
                  /><EyeInvisibleOutlined
                    v-else
                    class="arp-visible"
                    @click="handleVisibilityChange($event, result.id)"
                  />
                </button>
              </template>
            </section>
          </div>
          <a-empty v-else class="arp-empty" description="暂无匹配的标注对象" />
          <section
            v-if="globalTags.length"
            class="arp-global-group"
            :class="{ 'arp-global-group--expanded': globalTagsExpanded }"
          >
            <button
              type="button"
              class="arp-global-header"
              :aria-expanded="globalTagsExpanded"
              @click="handleGlobalTagsToggle"
            >
              <span class="arp-group-dot" />
              <span class="arp-global-title">全局标签</span>
              <CaretDownOutlined v-if="globalTagsExpanded" />
              <CaretRightOutlined v-else />
            </button>
            <div v-if="globalTagsExpanded" class="arp-global-items">
              <button
                v-for="tag in globalTags"
                :key="tag.id"
                type="button"
                class="arp-result arp-global-result"
                :data-result-id="tag.id"
                :class="{
                  'arp-result--selected': tag.id === selectedResultId,
                }"
                @click="handleSelect(tag.id)"
              >
                <span class="arp-result-index">{{ tag.order }}</span>
                <span class="arp-result-name">{{ tag.labelName }}</span>
              </button>
            </div>
          </section>
        </div>
      </template>
      <div v-else class="arp-comments-list">
        <a-empty
          v-if="!filteredComments.length"
          class="arp-empty"
          description="暂无匹配的批注"
        />
        <template v-else>
          <article
            v-for="comment in filteredComments"
            :key="comment.id"
            class="arp-comment"
          >
            <header class="arp-comment-header">
              <strong>#{{ comment.order }}</strong>
              <span
                class="arp-comment-type"
                :class="{
                  'arp-comment-type--must-fix': comment.type === 'must-fix',
                  'arp-comment-type--suggestion': comment.type === 'suggestion',
                }"
              >
                {{ comment.type === "must-fix" ? "必须修改" : "建议修改" }}
              </span>
            </header>
            <div class="arp-comment-label">{{ comment.labelName }}</div>
            <div class="arp-comment-reason">{{ comment.reason }}</div>
          </article>
        </template>
      </div>
    </div>
    <nav class="arp-tabs" aria-label="标注面板页签" role="tablist">
      <button
        type="button"
        role="tab"
        aria-label="标注对象"
        title="标注对象"
        :class="{ 'arp-tab--active': activeTab === 'results' }"
        @click="handleTabChange('results')"
      >
        <ScanOutlined />
      </button>
      <button
        type="button"
        role="tab"
        aria-label="质检批注"
        title="质检批注"
        :class="{ 'arp-tab--active': activeTab === 'comments' }"
        @click="handleTabChange('comments')"
      >
        <MessageOutlined />
      </button>
    </nav>
  </aside>
</template>

<style scoped lang="less">
.annotation-result-panel {
  position: absolute;
  z-index: 10;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  width: 358px;
  overflow: visible;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #111c2c;
  color: #e7effb;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.annotation-result-panel::before {
  position: absolute;
  top: -1px;
  bottom: -1px;
  left: -11px;
  width: 10px;
  background: #08111f;
  content: "";
  pointer-events: none;
}
.annotation-result-panel--closed {
  width: 48px;
}
.arp-detail-slot {
  position: absolute;
  z-index: 1;
  top: 0;
  right: calc(100% + 10px);
  bottom: 0;
  width: 330px;
}
.arp-tabs {
  display: flex;
  width: 48px;
  flex: 0 0 48px;
  flex-direction: column;
  align-items: center;
  gap: 0;
  padding-top: 0;
  border-left: 1px solid #20314a;
  border-radius: 0 8px 8px 0;
  background: #0d1726;
}
.annotation-result-panel--closed .arp-tabs {
  border-left: 0;
  border-radius: 8px;
}
.arp-tabs button {
  display: grid;
  width: 36px;
  height: 55px;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #8297b0;
  cursor: pointer;
  font-size: 19px;
}
.arp-tabs button:hover {
  color: #dbe9f8;
}
.arp-tabs .arp-tab--active {
  position: relative;
  z-index: 1;
  width: 49px;
  margin-left: -1px;
  border-color: transparent;
  border-radius: 4px 0 0 4px;
  background: #111c2c;
  color: #1ce1bf;
}
.arp-content {
  display: flex;
  width: 310px;
  min-width: 310px;
  flex: 0 0 310px;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px 0 0 8px;
  background: #111c2c;
}
.arp-header {
  display: flex;
  height: 55px;
  min-height: 55px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 16px;
  border-bottom: 1px solid #20314a;
}
.arp-header strong {
  font-size: 16px;
}
.arp-close-button {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  border: 0;
  background: transparent;
  color: #8297b0;
  cursor: pointer;
  font-size: 16px;
}
.arp-close-button:hover {
  color: #dbe9f8;
}
.arp-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 12px 8px;
}
.arp-search {
  display: flex;
  min-width: 0;
  height: 36px;
  flex: 1;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid #344861;
  border-radius: 4px;
  background: #0d1726;
  color: #8397b0;
}
.arp-search input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: #dbe7f6;
  font-size: 13px;
}
.arp-search input::placeholder {
  color: #60748e;
}
.arp-filter-button {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border: 1px solid #344861;
  border-radius: 4px;
  background: #0d1726;
  color: #8397b0;
  cursor: default;
  font-size: 17px;
}
.arp-list {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-top: 1px solid #20314a;
}
.arp-groups-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.arp-group {
  padding: 10px 12px 0;
}
.arp-group h3 {
  display: flex;
  align-items: center;
  margin: 0 0 8px;
  color: #d9e7f4;
  font-size: 13px;
  font-weight: 600;
}
.arp-group-eye,
.arp-group-toggle {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  margin-left: 4px;
  border: 0;
  background: transparent;
  color: #8297b0;
  cursor: pointer;
  font-size: 15px;
}
.arp-group-eye {
  margin-left: auto;
}
.arp-group-eye:hover,
.arp-group-toggle:hover {
  color: #dbe9f8;
}
.arp-group em {
  color: #8397b0;
  font-style: normal;
  font-weight: normal;
}
.arp-group-dot {
  width: 7px;
  height: 7px;
  margin-right: 7px;
  border-radius: 50%;
  background: #00c9aa;
}
.arp-result {
  display: flex;
  width: 100%;
  height: 36px;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  padding: 0 9px;
  border: 1px solid #263b57;
  border-radius: 3px;
  background: #142238;
  color: #b9c8d9;
  cursor: pointer;
  text-align: left;
}
.arp-result--selected {
  border-color: #00c9aa;
  background: #124440;
  color: #e6fffb;
}
.arp-result-index {
  display: grid;
  width: 18px;
  height: 18px;
  place-items: center;
  border-radius: 50%;
  background: #293d58;
  font-size: 11px;
}
.arp-result-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.arp-result-source {
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 600;
}
.arp-result-source--ai {
  color: #64a8ff;
}
.arp-result-source--manual {
  color: #00c9aa;
}
.arp-visible {
  color: #7f96af;
}
.arp-empty {
  margin: auto 0;
}
.arp-empty :deep(.ant-empty-description) {
  color: #8195ad;
}
.arp-comments-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  border-top: 1px solid #20314a;
}
.arp-comment {
  padding: 18px 14px 20px;
  border-bottom: 1px solid #20314a;
  color: #d9e7f4;
}
.arp-comment-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #f0f5fb;
  font-size: 16px;
}
.arp-comment-label {
  margin-top: 18px;
  color: #e7effb;
  font-size: 16px;
  font-weight: 600;
}
.arp-comment-reason {
  margin-top: 16px;
  color: #aebed0;
  font-size: 14px;
  line-height: 1.5;
}
.arp-comment-type {
  display: inline-flex;
  margin-left: auto;
  padding: 4px 10px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.2;
}
.arp-comment-type--must-fix {
  color: #f06b6b;
}
.arp-comment-type--suggestion {
  color: #f2ad4b;
}
.arp-global-group {
  flex: 0 0 auto;
  padding: 10px 12px 12px;
  border-top: 1px solid #20314a;
  background: #111c2c;
}
.arp-global-group--expanded {
  display: flex;
  min-height: 0;
  flex: 0 0 50%;
  flex-direction: column;
}
.arp-global-header {
  display: flex;
  width: 100%;
  height: 30px;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #d9e7f4;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
}
.arp-global-header:hover {
  color: #e6fffb;
}
.arp-global-title {
  flex: 1;
}
.arp-global-result {
  margin-top: 0;
  margin-bottom: 0;
}
.arp-global-items {
  flex: 1;
  min-height: 0;
  padding: 6px 0 0;
  overflow-y: auto;
}
.arp-global-result + .arp-global-result {
  margin-top: 6px;
}
</style>
