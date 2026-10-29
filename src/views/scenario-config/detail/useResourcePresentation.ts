import { computed, ref, type ShallowRef } from "vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  matchesResource as matches,
  type WorkbenchData,
} from "@/api/scenario-workbench";
import type { ResourceModule } from "@/api/scenario-workbench/types";
import type { CardItem } from "./components/ResourceCards.vue";
import {
  moduleTitles,
  moduleStatuses,
  tableFields,
  statusColors,
  options,
} from "./config";
import { useText } from "./useText";

/** 页面展示转换只读取资源原值；卡片筛选和公共表格共用同一份查询结果。 */
export function useResourcePresentation(
  props: Readonly<{ module: ResourceModule }>,
  demo: ShallowRef<WorkbenchData>,
) {
  const { tr } = useText();
  const query = ref(""),
    status = ref("all"),
    category = ref("all");
  const nameTitles: Partial<Record<ResourceModule, string>> = {
    projects: "projectName",
    tasks: "taskName",
    evaluations: "evaluationName",
  };
  const meta = computed(() => moduleTitles[props.module]);
  /** 场景任务将三类处理中状态统一展示，原始状态仍用于过滤和持久化。 */
  function isTaskInProgress(value: string): boolean {
    return (
      props.module === "tasks" &&
      ["annotating", "reviewing", "rejected"].includes(value)
    );
  }
  /** 仅合并任务状态文案，其他资源继续使用各自状态含义。 */
  function statusText(value: string): string {
    return tr(isTaskInProgress(value) ? "running" : value);
  }
  /** 筛选保留原始分类，统一前缀后以子阶段区分同一展示状态。 */
  function statusFilterText(value: string): string {
    return tr(isTaskInProgress(value) ? `taskStatusFilters.${value}` : value);
  }
  const isCards = computed(() =>
    ["assets", "models", "workflows"].includes(props.module),
  );
  const allRows = computed(() => demo.value[props.module]);
  // 从实体原值过滤，状态翻译仅用于显示，避免中文筛选值污染业务状态。
  const rows = computed(() =>
    allRows.value.filter(
      (row) =>
        matches(row, query.value) &&
        (status.value === "all" || row.status === status.value) &&
        (category.value === "all" ||
          categoryValue(row).includes(category.value)),
    ),
  );
  const statuses = computed(() => [
    { value: "all", label: tr("all") },
    ...Array.from(new Set(allRows.value.map((row) => row.status))).map(
      (value) => ({ value, label: tr(value) }),
    ),
  ]);
  const categories = computed(() => [
    { value: "all", label: tr("allTypes") },
    ...options(
      props.module === "assets"
        ? ["Camera", "LiDAR", "Radar", "IMU"]
        : Array.from(new Set(allRows.value.map(categoryValue))),
    ),
  ]);
  const columns = computed<DmTableColumn[]>(() => [
    ...(tableFields[props.module] ?? []).map((key) => ({
      title: tr(key === "name" ? (nameTitles[props.module] ?? "name") : key),
      dataIndex: key,
      key,
      width:
        key === "name"
          ? 300
          : ["workflow", "project", "model", "dataset", "solution"].includes(
                key,
              )
            ? 220
            : 130,
      // 进度为组合控件，文本省略会在条形和百分比外多生成省略号。
      ellipsis: key !== "progress",
      dmFilter:
        key === "status" || key === "type"
          ? {
              type: "enum" as const,
              options: Array.from(
                new Set(
                  key === "status"
                    ? moduleStatuses[props.module]
                    : allRows.value.map((row) => String(Reflect.get(row, key))),
                ),
              ).map((value) => ({
                value,
                label: key === "status" ? statusFilterText(value) : value,
              })),
            }
          : undefined,
      fixed: key === "name" ? ("left" as const) : undefined,
      sorter: key === "progress" || key === "quantity" || key === "quality",
    })),
    // 项目与任务通过名称查看详情，不再显示重复的操作列。
    ...(props.module === "projects" || props.module === "tasks"
      ? []
      : [
          {
            title: tr("action"),
            key: "action",
            width: 100,
            fixed: "right" as const,
            className: "table-actions-cell",
          },
        ]),
  ]);
  const tableData = computed(() =>
    rows.value.map((row) => ({
      ...row,
      statusDisplay: statusText(row.status),
      statusColor:
        statusColors[isTaskInProgress(row.status) ? "running" : row.status],
    })),
  );
  const cards = computed<CardItem[]>(() => {
    // 仅对当前类型读取其字段，其他实体不靠类型断言猜字段。
    if (props.module === "assets")
      return demo.value.assets
        .filter((row) => rows.value.some((r) => r.key === row.key))
        .map((row) => ({
          key: row.key,
          name: row.name,
          description: row.description,
          stats: [
            { label: "storage", value: row.storage },
            { label: "sampleCount", value: row.sampleCount.toLocaleString() },
          ],
        }));
    if (props.module === "models")
      return demo.value.models
        .filter((row) => rows.value.some((r) => r.key === row.key))
        .map((row) => ({
          key: row.key,
          name: row.name,
          description: `${row.task} · ${row.relatedWorkflow}`,
          stats: [
            { label: "modelMetric", value: row.metric },
            { label: "currentVersion", value: row.version },
            { label: "deployment", value: row.deployment },
          ],
        }));
    return demo.value.workflows
      .filter((row) => rows.value.some((r) => r.key === row.key))
      .map((row) => ({
        key: row.key,
        name: row.name,
        description: row.description,
        stats: [
          { label: "nodes", value: row.nodes.length },
          { label: "successRate", value: `${row.successRate}%` },
          { label: "usageCount", value: row.usageCount },
        ],
      }));
  });
  /** 按模块读取过滤字段，缺省返回空字符串。 */
  function categoryValue(row: object): string {
    const key = meta.value.category;
    return key && key in row ? String(Reflect.get(row, key)) : "";
  }
  /** 卡片筛选恢复默认值，公共表格随结果集变化重置分页。 */
  function reset(): void {
    query.value = "";
    status.value = "all";
    category.value = "all";
  }
  return {
    meta,
    isCards,
    allRows,
    rows,
    statuses,
    categories,
    columns,
    tableData,
    cards,
    query,
    status,
    category,
    reset,
    statusText,
  };
}
