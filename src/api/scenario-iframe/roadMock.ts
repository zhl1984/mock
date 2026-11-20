import { i18n } from "@/locales";
import utils from "@/utils";
import type { ScenarioLabelPanelObject } from "@/views/scenario-iframe/type";
import { validateSchemaValues } from "@/views/scenario-iframe/templates/propertyForm";
import type {
  RoadAction,
  RoadIntent,
  RoadLabel,
  RoadMockHost,
  RoadSnapshot,
} from "@/views/scenario-iframe/layouts/road/types";

/**
 * 开发样例仅描述面板数据，不包含真实点云几何或服务端身份。
 * 车辆覆盖公共表单全部控件；行人用于验证不同标签 schema 的切换。
 */
const labels: RoadLabel[] = [
  {
    id: 1,
    label: "车辆",
    schema: [
      { id: "note", type: "TEXT", name: "备注", value: "", required: true },
      {
        id: "speed",
        type: "NUMBER",
        name: "速度",
        unit: "km/h",
        minValue: 0,
        maxValue: 200,
        value: 0,
      },
      { id: "parked", type: "BOOLEAN", name: "是否停放", value: false },
      {
        id: "direction",
        type: "RADIO",
        name: "方向",
        value: "forward",
        options: [
          { value: "forward", label: "正向" },
          { value: "reverse", label: "反向" },
        ],
      },
      {
        id: "features",
        type: "MULTI_SELECTION",
        name: "特征",
        value: ["normal"],
        options: [
          { value: "normal", label: "普通车辆" },
          { value: "large", label: "大型车辆" },
        ],
      },
      {
        id: "occlusion",
        type: "DROPDOWN",
        name: "遮挡程度",
        value: "none",
        options: [
          { value: "none", label: "无遮挡" },
          { value: "partial", label: "部分遮挡" },
        ],
      },
      { id: "observedAt", type: "DATE", name: "采集日期", value: "2026-10-26" },
      {
        id: "parkingNote",
        type: "TEXT",
        name: "停放说明",
        parent: "parked",
        parentValue: true,
        value: "",
      },
      {
        id: "source",
        type: "TEXT",
        name: "来源（只读）",
        readOnly: true,
        value: "Mock 模拟宿主",
      },
    ],
  },
  {
    id: 2,
    label: "行人",
    schema: [
      {
        id: "note",
        type: "TEXT",
        name: "备注",
        required: true,
        value: "行人样例",
      },
      { id: "moving", type: "BOOLEAN", name: "是否移动", value: false },
    ],
  },
];

/**
 * 从 schema 初始化值，直接复制默认值以保留 0、false 和数组。
 * 每个对象独享多选数组，防止编辑一个对象改变其他对象的默认值。
 */
function createObject(
  id: string,
  labelKey: number,
  name: string,
): ScenarioLabelPanelObject {
  const schema = labels.find((label) => label.id === labelKey)?.schema ?? [];
  return {
    id,
    label: name,
    labelKey,
    annotations: [`${id}-annotation`],
    visible: true,
    form: {
      ...Object.fromEntries(
        schema.map((field) => [field.id, utils.cloneDeep(field.value)]),
      ),
      note: `${name}的样例备注`,
    },
  };
}

/**
 * 仅由开发开关动态导入；每个实例独享草稿及内存保存区。
 * 参数来自路由会话，样例帧 ID 与 itemId 无关，避免将样本当作帧。
 * 此存储仅验证交互；刷新页面会重新初始化，不能代表后端持久化。
 */
export function createRoadMockHost(
  taskId: string,
  itemId: string,
  readOnly: boolean,
): RoadMockHost {
  const frames = [
    { id: "frame-1", name: "第 1 帧" },
    { id: "frame-2", name: "第 2 帧" },
  ];
  let objectsByFrame: Record<string, ScenarioLabelPanelObject[]> = {
    "frame-1": [
      createObject("car-1", 1, "车辆 1"),
      createObject("car-2", 1, "车辆 2"),
      createObject("person-1", 2, "行人 1"),
    ],
    "frame-2": [
      createObject("car-3", 1, "车辆 3"),
      createObject("person-2", 2, "行人 2"),
    ],
  };
  let persisted = utils.cloneDeep(objectsByFrame);
  let frameId = frames[0]!.id;
  let revision = 0;
  let labelId: number | null = 1;
  let objectId: string | number | null = null;
  let annotationId: string | number | null = null;
  let dirty = false;
  let resultFilterData: NonNullable<RoadSnapshot["resultFilterData"]> = {
    sources: [],
    sourceFilters: ["all"],
    filterAll: "all",
    withoutTaskId: "unassigned",
    activeSourceData: "unassigned",
    qualityFilters: { confidence: "all", occlusion: "all", annotator: "all" },
    objects: [],
    disabled: false,
  };

  /**
   * 只向面板返回脱离宿主内存的快照，禁止通过引用修改权威对象。
   * 分组计数即时聚合，不另存一份容易与删除操作不同步的计数状态。
   */
  function snapshot(): RoadSnapshot {
    const objects = objectsByFrame[frameId] ?? [];
    return utils.cloneDeep({
      context: { taskId, itemId, frameId, revision },
      labels: labels.map((label) => {
        const group = objects.filter((object) => object.labelKey === label.id);
        return {
          ...label,
          objectCount: group.length,
          visible: group.some((object) => object.visible !== false),
        };
      }),
      objects,
      labelId,
      objectId,
      annotationId,
      readOnly,
      dirty,
      resultFilterData,
    });
  }

  /**
   * 选中对象时同步标签；取消选择仅清空属性与标注选择。
   * 清空后仍保留当前标签，避免删除对象导致整个标签组被折叠。
   */
  function selectObject(id: string | number | null) {
    const object = objectsByFrame[frameId]?.find((item) => item.id === id);
    objectId = object?.id ?? null;
    annotationId = null;
    if (object) labelId = object.labelKey;
  }

  /**
   * 删除后清理失效选择，避免属性区仍指向已不存在的对象或标注。
   * 删除一个标注只清空标注选择，不隐式删除其所属对象。
   */
  function normalizeSelection() {
    const selected = objectsByFrame[frameId]?.find(
      (object) => object.id === objectId,
    );
    if (!selected) selectObject(null);
    else if (
      annotationId !== null &&
      !selected.annotations.includes(annotationId)
    )
      annotationId = null;
  }

  /** 展示操作不标脏，允许在只读模式下选择和临时显隐。 */
  function isViewAction(action: RoadAction) {
    return [
      "select-label",
      "select-object",
      "open-object-properties",
      "select-annotation",
      "label-visibility",
      "object-visibility",
      "update-result-filters",
    ].includes(action.type);
  }

  /**
   * 使用完整上下文拒绝旧事件，模拟 pc-tool 接收意图后回填的边界。
   * 成功操作增加会话版本；失效上下文返回原快照，不伪造成功修改。
   * 只读检查也在宿主执行，避免只依靠控件 disabled 限制写入。
   */
  function dispatch({ context, action }: RoadIntent): RoadSnapshot {
    if (
      context.taskId !== taskId ||
      context.itemId !== itemId ||
      context.frameId !== frameId ||
      context.revision !== revision
    )
      return snapshot();
    if (readOnly && !isViewAction(action)) return snapshot();
    const objects = objectsByFrame[frameId]!;
    const object =
      "objectId" in action
        ? objects.find((item) => item.id === action.objectId)
        : undefined;
    let changed = false;
    switch (action.type) {
      case "select-label":
        if (!labels.some((label) => label.id === action.labelId))
          return snapshot();
        labelId = action.labelId;
        selectObject(null);
        break;
      case "select-object":
        if (action.objectId !== null && !object) return snapshot();
        selectObject(action.objectId);
        break;
      case "open-object-properties":
        // Mock 只确认查看目标，浮窗显隐仍由真实 PC 宿主管理。
        if (!object) return snapshot();
        selectObject(object.id);
        break;
      case "label-visibility":
        objects
          .filter((item) => item.labelKey === action.labelId)
          .forEach((item) => {
            item.visible = action.visible;
          });
        break;
      case "object-visibility":
        if (!object) return snapshot();
        object.visible = action.visible;
        break;
      case "update-result-filters":
        resultFilterData = { ...resultFilterData, ...action.filters };
        break;
      case "rename-object":
        if (!object || !action.name.trim()) return snapshot();
        changed = object.label !== action.name.trim();
        object.label = action.name.trim();
        break;
      case "delete-object":
        if (!object) return snapshot();
        objectsByFrame[frameId] = objects.filter(
          (item) => item.id !== object.id,
        );
        changed = true;
        break;
      case "delete-label-objects":
        objectsByFrame[frameId] = objects.filter(
          (item) => item.labelKey !== action.labelId,
        );
        changed = objectsByFrame[frameId]!.length !== objects.length;
        break;
      case "select-annotation":
        if (!object?.annotations.includes(action.annotationId))
          return snapshot();
        selectObject(object.id);
        annotationId = action.annotationId;
        break;
      case "delete-annotation":
        if (!object?.annotations.includes(action.annotationId))
          return snapshot();
        object.annotations = object.annotations.filter(
          (id) => id !== action.annotationId,
        );
        changed = true;
        break;
      case "update-values": {
        // 属性只作用于当前选择；未知字段与只读字段不能通过消息绕过表单。
        if (!object || object.id !== objectId) return snapshot();
        const schema =
          labels.find((label) => label.id === object.labelKey)?.schema ?? [];
        for (const field of schema) {
          if (
            field.readOnly ||
            !Object.prototype.hasOwnProperty.call(action.values, field.id)
          )
            continue;
          const value = action.values[field.id];
          if (!utils.isEqual(object.form[field.id], value)) {
            object.form[field.id] = utils.cloneDeep(value);
            changed = true;
          }
        }
        break;
      }
    }
    dirty ||= changed;
    normalizeSelection();
    revision += 1;
    return snapshot();
  }

  /** 切帧保留各帧草稿，清空对象选择；版本在会话内单调递增。 */
  function switchFrame(nextFrameId: string) {
    if (!frames.some((frame) => frame.id === nextFrameId)) return snapshot();
    frameId = nextFrameId;
    selectObject(null);
    revision += 1;
    return snapshot();
  }

  /**
   * 模拟持久化整个样本；失败不替换已保存数据，也不清空草稿脏状态。
   * 不调用提交、不分配服务端对象 ID，避免掩盖正式接口尚未对齐的问题。
   */
  async function save(fail = false) {
    if (readOnly) throw new Error(i18n.global.t("scenarioRoad.readOnly"));
    if (fail) throw new Error(i18n.global.t("scenarioRoad.saveFailed"));
    persisted = utils.cloneDeep(objectsByFrame);
    dirty = false;
    revision += 1;
    return snapshot();
  }

  /** 从内存保存区回读全部帧；不模拟正式接口的版本及 ID 映射。 */
  function reload() {
    objectsByFrame = utils.cloneDeep(persisted);
    dirty = false;
    normalizeSelection();
    revision += 1;
    return snapshot();
  }

  /**
   * 提交前检查所有帧，定位首个错误对象，复用公共属性校验而不另造规则。
   * 定位动作只更新 UI 上下文，不保存、不修改对象，也不清除原有草稿。
   */
  function validate() {
    for (const frame of frames) {
      for (const object of objectsByFrame[frame.id] ?? []) {
        const schema =
          labels.find((label) => label.id === object.labelKey)?.schema ?? [];
        const errors = validateSchemaValues(schema, object.form);
        if (!errors.length) continue;
        frameId = frame.id;
        selectObject(object.id);
        revision += 1;
        return {
          snapshot: snapshot(),
          errors: errors.map((error) => ({
            ...error,
            message: `${frame.name} / ${object.label}：${error.message}`,
          })),
        };
      }
    }
    return { snapshot: snapshot(), errors: [] };
  }

  return { frames, snapshot, dispatch, switchFrame, save, reload, validate };
}
