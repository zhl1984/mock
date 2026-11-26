<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { message, Modal } from "ant-design-vue";
import {
  PlusOutlined,
  DeleteOutlined,
  AimOutlined,
  NodeIndexOutlined,
  DragOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import SkeletonCanvas, { type SkeletonTool } from "./SkeletonCanvas.vue";
import SkeletonColorInput from "./SkeletonColorInput.vue";
import {
  SKELETON_PRESET_NAMES,
  CUSTOM_SKELETON_PRESET,
  createSkeletonPreset,
} from "../skeleton-presets";
import {
  emptySkeleton,
  SKELETON_WIDTH,
  SKELETON_HEIGHT,
  appendSkeletonPoint,
  changeSkeletonPoint,
  removeSkeletonPoint,
  appendSkeletonEdge,
  appendEmptySkeletonEdge,
  changeSkeletonEdge,
  type SkeletonConfig,
  type SkeletonPoint,
  type SkeletonEdge,
  type SkeletonPosition,
} from "../skeleton-model";

const props = defineProps<{
  modelValue?: SkeletonConfig;
  labelColor: string;
}>();
const emit = defineEmits<{ "update:modelValue": [value: SkeletonConfig] }>();
const { t } = useI18n();
// 初始只查看配置，用户明确选择工具后才开启画布编辑。
const tool = ref<SkeletonTool | null>(null);
const config = computed(() => props.modelValue ?? emptySkeleton());
const tools = computed(() => [
  {
    value: "point" as const,
    name: t("labelSkeleton.pointTool"),
    icon: AimOutlined,
  },
  {
    value: "line" as const,
    name: t("labelSkeleton.lineTool"),
    icon: NodeIndexOutlined,
  },
  {
    value: "move" as const,
    name: t("labelSkeleton.moveTool"),
    icon: DragOutlined,
  },
]);
const selectedPreset = ref(CUSTOM_SKELETON_PRESET);
const presetOptions = computed(() => [
  { value: CUSTOM_SKELETON_PRESET, label: t("labelSkeleton.presets.custom") },
  ...SKELETON_PRESET_NAMES.map((name) => ({ value: name, label: name })),
]);
let presetDialog: ReturnType<typeof Modal.confirm> | undefined;

/** 手动编辑节点或边后即为自定义配置，不让下拉框误称仍是原始预设。 */
function publishConfig(value: SkeletonConfig): void {
  selectedPreset.value = CUSTOM_SKELETON_PRESET;
  emit("update:modelValue", value);
}

/** 受控下拉在确认前保留原值；取消不修改配置，选择自定义则保留当前内容继续编辑。 */
function handlePresetChange(value: unknown): void {
  if (
    typeof value !== "string" ||
    value === selectedPreset.value ||
    presetDialog
  )
    return;
  if (value === CUSTOM_SKELETON_PRESET) {
    selectedPreset.value = value;
    return;
  }
  if (!SKELETON_PRESET_NAMES.includes(value)) return;
  presetDialog = Modal.confirm({
    title: t("labelSkeleton.presets.title"),
    content: t("labelSkeleton.presets.content"),
    okText: t("labelSkeleton.presets.confirm"),
    cancelText: t("common.cancel"),
    onOk: () => {
      const preset = createSkeletonPreset(value, props.labelColor);
      if (preset) {
        selectedPreset.value = value;
        tool.value = null;
        emit("update:modelValue", {
          ...preset,
          showNames: config.value.showNames,
          syncPointColors: config.value.syncPointColors,
          syncEdgeColors: config.value.syncEdgeColors,
        });
      }
      presetDialog = undefined;
    },
    onCancel: () => {
      presetDialog = undefined;
    },
  });
}
// 切换标签会卸载编辑器，关闭原标签的待确认弹窗，避免误覆盖另一个标签。
onBeforeUnmount(() => presetDialog?.destroy());

const pointOptions = computed(() =>
  config.value.points.map((point, index) => ({
    value: point.id,
    label: point.name || t("labelSkeleton.defaultPoint", { number: index + 1 }),
  })),
);

/** 同一名字允许用户编辑，控件的无障碍名称仍包含顺序以便区分。 */
function fieldLabel(index: number, field: string): string {
  return t("labelSkeleton.pointField", {
    number: index + 1,
    field: t(`labelSkeleton.${field}`),
  });
}
/** 边表单区分起终点及颜色的控件名称。 */
function edgeLabel(index: number, field: string): string {
  return t("labelSkeleton.edgeField", {
    number: index + 1,
    field: t(`labelSkeleton.${field}`),
  });
}
/** 两个增点入口共用初始色复制，只读取新增时的标签颜色。 */
function addPoint(
  position: SkeletonPosition = {
    x: SKELETON_WIDTH / 2,
    y: SKELETON_HEIGHT / 2,
  },
): void {
  let number = config.value.points.length + 1;
  while (
    config.value.points.some(
      (point) => point.name === t("labelSkeleton.defaultPoint", { number }),
    )
  )
    number++;
  publishConfig(
    appendSkeletonPoint(
      config.value,
      position,
      t("labelSkeleton.defaultPoint", { number }),
      props.labelColor,
    ),
  );
}
/** 更新名称/颜色或坐标时替换草稿，不直接改写父组件props。 */
function updatePoint(
  id: string,
  patch: Partial<Omit<SkeletonPoint, "id">>,
): void {
  publishConfig(changeSkeletonPoint(config.value, id, patch));
}
/** 坐标清空或非数字时恢复当前坐标，不让无效数值进入画布。 */
function updateCoordinate(
  point: SkeletonPoint,
  field: "x" | "y",
  value: number | string | null,
): void {
  if (value === null || value === "" || !Number.isFinite(Number(value))) {
    publishConfig({ ...config.value });
    return;
  }
  updatePoint(point.id, { [field]: Number(value) });
}
/** 删除点级联清理边，下拉框和画布读取同一份结果。 */
function deletePoint(id: string): void {
  publishConfig(removeSkeletonPoint(config.value, id));
}
/** 画布拖动连线必须有两个有效点，不接受自连、正反重复。 */
function connect(startId: string, endId: string): void {
  const next = appendSkeletonEdge(config.value, startId, endId);
  if (next === config.value) {
    message.warning(t("labelSkeleton.invalidEdge"));
    return;
  }
  publishConfig(next);
}
/** 表单增加端点为空、颜色为黑色的行，支持逐项选填。 */
function addEdge(): void {
  publishConfig(appendEmptySkeletonEdge(config.value));
}
/** 下拉框清空事件转成显式空值，JSON保存后不会丢失草稿字段。 */
function updateEndpoint(
  id: string,
  field: "startId" | "endId",
  value: unknown,
): void {
  updateEdge(id, { [field]: typeof value === "string" ? value : "" });
}
/** 改端点或颜色仍保留原边ID，非法端点选择提示后维持原关系。 */
function updateEdge(
  id: string,
  patch: Partial<Omit<SkeletonEdge, "id">>,
): void {
  const next = changeSkeletonEdge(config.value, id, patch);
  if (next === config.value) {
    message.warning(t("labelSkeleton.invalidEdge"));
    return;
  }
  publishConfig(next);
}
/** 删除边不删除两端点，表单与画布即时同步。 */
function deleteEdge(id: string): void {
  publishConfig({
    ...config.value,
    edges: config.value.edges.filter((edge) => edge.id !== id),
  });
}
/** 显示名称只影响本标签的画布显示，并随完整配置保存。 */
function toggleNames(value: boolean | string | number): void {
  publishConfig({ ...config.value, showNames: Boolean(value) });
}
/** 切换同步策略保留现有配色和预设选择，下一次同类改色时才应用。 */
function toggleColorSync(
  field: "syncPointColors" | "syncEdgeColors",
  value: boolean | string | number,
): void {
  emit("update:modelValue", { ...config.value, [field]: Boolean(value) });
}
</script>

<template>
  <div class="ske-editor font-base">
    <section class="ske-section">
      <h3 class="ske-label font-base">
        {{ t("labelSkeleton.canvasHeading") }}
      </h3>
      <SkeletonCanvas
        :config="config"
        :tool="tool"
        @add="addPoint"
        @move="updatePoint"
        @connect="connect"
      >
        <template #toolbar>
          <div class="ske-toolbar">
            <div
              class="ske-tools"
              role="group"
              :aria-label="t('labelSkeleton.canvasTools')"
            >
              <a-button
                v-for="item in tools"
                :key="item.value"
                :type="tool === item.value ? 'primary' : 'default'"
                :aria-pressed="tool === item.value"
                @click="tool = item.value"
              >
                <template #icon><component :is="item.icon" /></template
                >{{ item.name }}
              </a-button>
              <a-select
                class="ske-preset"
                :value="selectedPreset"
                :options="presetOptions"
                :aria-label="t('labelSkeleton.presets.label')"
                @change="handlePresetChange"
              />
            </div>
            <div class="ske-switches">
              <label class="ske-toggle">
                <span>{{ t("labelSkeleton.syncPointColors") }}</span>
                <a-switch
                  :checked="config.syncPointColors ?? false"
                  :aria-label="t('labelSkeleton.syncPointColors')"
                  @update:checked="toggleColorSync('syncPointColors', $event)"
                />
              </label>
              <label class="ske-toggle">
                <span>{{ t("labelSkeleton.syncEdgeColors") }}</span>
                <a-switch
                  :checked="config.syncEdgeColors ?? false"
                  :aria-label="t('labelSkeleton.syncEdgeColors')"
                  @update:checked="toggleColorSync('syncEdgeColors', $event)"
                />
              </label>
              <label class="ske-show-names ske-toggle"
                ><span>{{ t("labelSkeleton.showNames") }}</span
                ><a-switch
                  :checked="config.showNames"
                  :aria-label="t('labelSkeleton.showNames')"
                  @update:checked="toggleNames"
              /></label>
            </div>
          </div>
        </template>
      </SkeletonCanvas>
    </section>

    <section class="ske-section">
      <h3 class="ske-label font-base">{{ t("labelSkeleton.points") }}</h3>
      <div class="ske-table-frame">
        <div class="ske-table-scroll">
          <table class="ske-table ske-table--points">
            <thead>
              <tr>
                <th>{{ t("labelSkeleton.name") }}</th>
                <th>{{ t("labelSkeleton.x") }}</th>
                <th>{{ t("labelSkeleton.y") }}</th>
                <th class="ske-centered">
                  {{ t("labelSkeleton.pointColor") }}
                </th>
                <th class="ske-centered">{{ t("labelSkeleton.actions") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(point, index) in config.points"
                :key="point.id"
                :data-skeleton-point-row="point.id"
              >
                <td>
                  <a-input
                    :value="point.name"
                    :aria-label="fieldLabel(index, 'name')"
                    @update:value="updatePoint(point.id, { name: $event })"
                  />
                </td>
                <td>
                  <a-input-number
                    :value="point.x"
                    :min="0"
                    :max="SKELETON_WIDTH"
                    :precision="2"
                    :aria-label="fieldLabel(index, 'x')"
                    @update:value="updateCoordinate(point, 'x', $event)"
                  />
                </td>
                <td>
                  <a-input-number
                    :value="point.y"
                    :min="0"
                    :max="SKELETON_HEIGHT"
                    :precision="2"
                    :aria-label="fieldLabel(index, 'y')"
                    @update:value="updateCoordinate(point, 'y', $event)"
                  />
                </td>
                <td class="ske-centered">
                  <SkeletonColorInput
                    :value="point.color"
                    :label="fieldLabel(index, 'pointColor')"
                    @update:value="updatePoint(point.id, { color: $event })"
                  />
                </td>
                <td class="ske-centered">
                  <a-tooltip :title="t('labelSkeleton.deletePoint')"
                    ><a-button
                      type="text"
                      danger
                      :aria-label="fieldLabel(index, 'deletePoint')"
                      @click="deletePoint(point.id)"
                      ><DeleteOutlined /></a-button
                  ></a-tooltip>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <a-button type="text" block class="ske-add" @click="addPoint()"
          ><PlusOutlined />{{ t("labelSkeleton.addPoint") }}</a-button
        >
      </div>
    </section>

    <section class="ske-section">
      <h3 class="ske-label font-base">{{ t("labelSkeleton.edges") }}</h3>
      <div class="ske-table-frame">
        <div class="ske-table-scroll">
          <table class="ske-table ske-table--edges">
            <thead>
              <tr>
                <th>{{ t("labelSkeleton.start") }}</th>
                <th>{{ t("labelSkeleton.end") }}</th>
                <th class="ske-centered">{{ t("labelSkeleton.edgeColor") }}</th>
                <th class="ske-centered">{{ t("labelSkeleton.actions") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(edge, index) in config.edges"
                :key="edge.id"
                :data-skeleton-edge-row="edge.id"
              >
                <td>
                  <a-select
                    :value="edge.startId || undefined"
                    :options="pointOptions"
                    allow-clear
                    :placeholder="t('labelSkeleton.selectPoint')"
                    :aria-label="edgeLabel(index, 'start')"
                    @update:value="updateEndpoint(edge.id, 'startId', $event)"
                  />
                </td>
                <td>
                  <a-select
                    :value="edge.endId || undefined"
                    :options="pointOptions"
                    allow-clear
                    :placeholder="t('labelSkeleton.selectPoint')"
                    :aria-label="edgeLabel(index, 'end')"
                    @update:value="updateEndpoint(edge.id, 'endId', $event)"
                  />
                </td>
                <td class="ske-centered">
                  <SkeletonColorInput
                    :value="edge.color"
                    :label="edgeLabel(index, 'edgeColor')"
                    @update:value="updateEdge(edge.id, { color: $event })"
                  />
                </td>
                <td class="ske-centered">
                  <a-tooltip :title="t('labelSkeleton.deleteEdge')"
                    ><a-button
                      type="text"
                      danger
                      :aria-label="edgeLabel(index, 'deleteEdge')"
                      @click="deleteEdge(edge.id)"
                      ><DeleteOutlined /></a-button
                  ></a-tooltip>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <a-button type="text" block class="ske-add" @click="addEdge"
          ><PlusOutlined />{{ t("labelSkeleton.addEdge") }}</a-button
        >
      </div>
    </section>
  </div>
</template>

<style scoped lang="less">
/* 两张配置表沿用属性信息表头、线框及底部增加操作的样式节奏。 */
.ske-editor {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}
.ske-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.ske-tools,
.ske-toggle,
.ske-switches {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ske-tools {
  flex-wrap: wrap;
}
.ske-preset {
  width: 168px;
}
.ske-toggle {
  gap: 12px;
  white-space: nowrap;
}
/* 右侧开关在窄画布中整体换行，保留点、边、名称的阅读顺序。 */
.ske-switches {
  margin-left: auto;
  gap: 12px 24px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.ske-section {
  min-width: 0;
}
/* 次级标题与基本信息的字段标签保持相同的字号、字重及8px间距。 */
.ske-label {
  margin: 0 0 8px;
  font-weight: 600;
  color: var(--dm-text);
}
.ske-table-frame {
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  overflow: hidden;
}
.ske-table-scroll {
  overflow-x: auto;
}
.ske-table {
  display: block;
  width: 100%;
  min-width: 1040px;
  border-collapse: collapse;
}
.ske-table th {
  font-weight: 600;
  text-align: left;
}
/* 标题与颜色控件、删除按钮使用同一单元格中心线。 */
.ske-table .ske-centered {
  text-align: center;
}
.ske-table :deep(.ant-input-number),
.ske-table :deep(.ant-select) {
  width: 100%;
}
/* 两张表共用轨道：名称400px，坐标188+24+188px，外部间距均分。 */
.ske-table thead,
.ske-table tbody {
  display: block;
}
.ske-table tr {
  display: grid;
  grid-template-columns:
    400px minmax(24px, 1fr) 188px 24px 188px
    minmax(24px, 1fr) 72px minmax(24px, 1fr) 64px;
  align-items: center;
  padding: 12px 16px;
}
.ske-table thead tr {
  background: var(--dm-fill-4);
}
.ske-table tbody tr {
  min-height: 64px;
  border-top: 1px solid var(--dm-border-2);
}
.ske-table th,
.ske-table td {
  min-width: 0;
  height: auto;
  padding: 0;
  border: 0;
  background: transparent;
}
/* 单元格只占内容轨道，留白轨道不用空单元格，保持表格语义。 */
.ske-table tr > :nth-child(1) {
  grid-column: 1;
}
.ske-table--points tr > :nth-child(2) {
  grid-column: 3;
}
.ske-table--points tr > :nth-child(3) {
  grid-column: 5;
}
.ske-table--points tr > :nth-child(4),
.ske-table--edges tr > :nth-child(3) {
  grid-column: 7;
}
.ske-table--points tr > :nth-child(5),
.ske-table--edges tr > :nth-child(4) {
  grid-column: 9;
}
/* 终点横跨两坐标及内部间距，合计正好400px。 */
.ske-table--edges tr > :nth-child(2) {
  grid-column: 3 / 6;
}
.ske-add {
  height: 40px;
  border-top: 1px dashed var(--dm-border-2);
  border-radius: 0;
}
</style>
