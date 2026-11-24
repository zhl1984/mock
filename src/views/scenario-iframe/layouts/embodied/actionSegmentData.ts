import utils from "@/utils";
import type { ActionForm } from "./actionProperty";
import { mergeSegmentState, type ActionSegment } from "./actionSegments";
import {
  frameToTime,
  timeToFrame,
  validVideoRange,
  type VideoMetadata,
} from "./videoPosition";

type SegmentId = ActionSegment["id"];
type Summary = Omit<ActionSegment, "values" | "labelName" | "name">;
/** 接口原字段保留，避免编辑时丢失模型来源等业务元信息。 */
export interface SegmentObject {
  [key: string]: unknown;
  id?: number | string;
  name: string | null;
  labelId: number | null;
  labelAttributes: Record<string, unknown> | null;
  reviewAction?: string | null;
  classAttributes: {
    [key: string]: unknown;
    frontObject?: Record<string, unknown> | null;
  } | null;
}

/** 只保护可读取的接口结构，不在初始化阶段执行业务必填校验。 */
function readObjects(value: unknown): SegmentObject[] | null {
  if (value === null) return [];
  if (
    !value ||
    typeof value !== "object" ||
    !("SEGMENT" in value) ||
    !Array.isArray(value.SEGMENT)
  )
    return null;
  const result: SegmentObject[] = [];
  for (const item of value.SEGMENT) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    if (
      !(
        item.id == null ||
        typeof item.id === "number" ||
        typeof item.id === "string"
      )
    )
      return null;
    if (
      !(
        item.labelAttributes == null ||
        (typeof item.labelAttributes === "object" &&
          !Array.isArray(item.labelAttributes))
      )
    )
      return null;
    if (
      !(
        item.classAttributes == null ||
        (typeof item.classAttributes === "object" &&
          !Array.isArray(item.classAttributes))
      )
    )
      return null;
    result.push(utils.cloneDeep(item));
  }
  return result;
}

/** 初始化快照、场景概要和属性缓存独立存储，UI 读取时才合成完整表单。 */
export class SegmentData {
  private baseline: SegmentObject[] = [];
  private summaries: Summary[] = [];
  private attributes = new Map<SegmentId, ActionForm["values"]>();
  private names = new Map<SegmentId, string>();
  dataReady = false;
  stateReady = false;
  activeId: SegmentId = null;

  /** 切样本时同时清空基准与缓存，不将上一样本误判为删除。 */
  reset() {
    this.baseline = [];
    this.summaries = [];
    this.attributes.clear();
    this.names.clear();
    this.dataReady = false;
    this.stateReady = false;
    this.activeId = null;
  }

  /** 接口结果只建立基准；state 先到时保留其编辑概要。 */
  initialize(value: unknown): boolean {
    const objects = readObjects(value);
    if (!objects) return false;
    this.baseline = objects;
    this.dataReady = true;
    for (const object of objects) {
      if (object.id == null || object.reviewAction === "DELETE") continue;
      const current = this.summaries.find((item) => item.id === object.id);
      // 不用旧标签属性覆盖已更换标签的场景草稿或已编辑的缓存。
      if (
        (!current || current.labelId === object.labelId) &&
        !this.attributes.has(object.id)
      ) {
        this.attributes.set(
          object.id,
          utils.cloneDeep(object.labelAttributes ?? {}),
        );
        this.names.set(object.id, object.name ?? "");
      }
    }
    return true;
  }

  /** 场景只维护概要，按稳定 ID 保留属性，标签切换才清空。 */
  state(value: unknown): boolean {
    const result = mergeSegmentState(value, this.items());
    if (!result) return false;
    const previous = this.summaries;
    for (const item of result.items) {
      const old =
        previous.find((entry) => entry.id === item.id) ??
        this.baseline.find((entry) => entry.id != null && entry.id === item.id);
      if (old && old.labelId !== item.labelId) {
        this.attributes.set(item.id, {});
        this.names.set(item.id, item.labelName);
      }
    }
    const ids = new Set(result.items.map((item) => item.id));
    for (const id of this.attributes.keys()) {
      if (!ids.has(id)) {
        this.attributes.delete(id);
        this.names.delete(id);
      }
    }
    this.summaries = result.items.map(
      ({ id, labelId, start, end, status }) => ({
        id,
        labelId,
        start,
        end,
        status,
      }),
    );
    this.activeId = result.activeId;
    this.stateReady = true;
    return true;
  }

  /** 返回展示快照，不让组件直接修改缓存或历史基准。 */
  items(): ActionSegment[] {
    return this.summaries.map((item) => ({
      ...item,
      labelName: this.names.get(item.id) ?? "",
      name: this.names.get(item.id) ?? "",
      values: utils.cloneDeep(this.attributes.get(item.id) ?? {}),
    }));
  }

  /** 属性消息完整替换当前项属性，概要变动由调用方判断是否通知场景。 */
  edit(
    id: SegmentId,
    form: ActionForm,
    context?: { video: VideoMetadata | null; frameMode: boolean },
  ) {
    if (id === null || !this.summaries.some((item) => item.id === id)) return;
    const previous = this.summaries.find((item) => item.id === id);
    this.attributes.set(id, utils.cloneDeep(form.values));
    this.names.set(id, form.labelName);
    this.summaries = this.summaries.map((item) =>
      item.id === id
        ? {
            id,
            labelId: form.labelId,
            start: form.start,
            end: form.end,
            status: form.status,
          }
        : item,
    );
    // 仅结束位置变更触发重算；属性编辑及重复中继不重复裁剪。
    if (
      context &&
      previous?.end !== form.end &&
      validVideoRange(form.start, form.end, context.video, true)
    ) {
      this.trimFollowing(id, form.start!, form.end!, context);
    }
  }

  /** 按时间顺序裁剪后续交叠项，保留属性与历史基准以复用模型删除协议。 */
  private trimFollowing(
    id: SegmentId,
    start: number,
    end: number,
    context: { video: VideoMetadata | null; frameMode: boolean },
  ) {
    const position = (time: number) =>
      context.frameMode ? timeToFrame(time, context.video)! : time;
    const boundary = position(end);
    const next = context.frameMode
      ? frameToTime(boundary + 1, context.video)
      : Number((end + 0.001).toFixed(3));
    this.summaries = this.summaries.flatMap((item) => {
      // 更早片段和未完成时段不参与结束位置扩展的裁剪。
      if (
        item.id === id ||
        item.start === null ||
        item.end === null ||
        item.start <= start ||
        position(item.start) > boundary
      )
        return [item];
      if (
        position(item.end) <= boundary ||
        next === null ||
        position(next) >= position(item.end)
      ) {
        this.attributes.delete(item.id);
        this.names.delete(item.id);
        return [];
      }
      return [{ ...item, start: next, status: "pending" as const }];
    });
  }

  /** 清理当前数据；历史快照用于区分人工省略和模型删除覆盖。 */
  remove(id: SegmentId) {
    this.summaries = this.summaries.filter((item) => item.id !== id);
    this.attributes.delete(id);
    this.names.delete(id);
    this.activeId = null;
  }

  /** 收集时组装接口对象；场景临时 ID 永远不作为新增接口 ID。 */
  collect(): { SEGMENT: SegmentObject[] } {
    const objects: SegmentObject[] = [];
    for (const item of this.items()) {
      const original = this.baseline.find(
        (object) => object.id != null && object.id === item.id,
      );
      const object: SegmentObject = {
        ...(original ?? { source: "HUMAN" }),
        name: item.labelName,
        labelId: item.labelId,
        labelAttributes: item.values,
        classAttributes: {
          ...(original?.classAttributes ?? { modelObject: null }),
          frontObject: {
            ...original?.classAttributes?.frontObject,
            type: "TIME_INTERVAL",
            startSeconds: item.start,
            endSeconds: item.end,
            confirmationStatus:
              item.status === null
                ? null
                : item.status === "confirmed"
                  ? "CONFIRMED"
                  : "PENDING",
          },
        },
      };
      // 空名称和空属性只在表单中归一；未编辑时保留接口原来的 null。
      const normalizedOriginal = original
        ? {
            ...original,
            name: original.name ?? "",
            labelAttributes: original.labelAttributes ?? {},
          }
        : undefined;
      // 已存在的人工结果无需重写字段；模型结果仍由下方判断是否生成覆盖。
      if (
        original?.source !== "MODEL" &&
        original &&
        utils.isEqual(object, normalizedOriginal)
      ) {
        objects.push(original);
        continue;
      }
      if (original?.source === "MODEL") {
        // 未编辑的模型不写入人工快照；编辑后新建人工 MODIFY，关联模型。
        if (utils.isEqual(object, normalizedOriginal)) continue;
        delete object.id;
        object.originObjectId = original.id;
        object.reviewAction = "MODIFY";
      } else {
        // 已保存人工 ADD 再次编辑仍是 ADD；有模型来源才属于 MODIFY。
        object.reviewAction =
          original?.originObjectId != null ? "MODIFY" : "ADD";
        object.originObjectId = original?.originObjectId ?? null;
      }
      object.source = "HUMAN";
      if (object.id == null)
        object.frontId = `segment:${typeof item.id}:${item.id}`;
      objects.push(object);
    }
    for (const original of this.baseline) {
      if (
        original.source === "MODEL" &&
        original.id != null &&
        !this.summaries.some((item) => item.id === original.id)
      ) {
        objects.push({
          // 模型结果不可删除；新增人工覆盖，不能拿模型 ID 更新原记录。
          frontId: `segment-delete:${typeof original.id}:${original.id}`,
          name: original.name,
          labelId: original.labelId,
          labelAttributes: original.labelAttributes,
          source: "HUMAN",
          originObjectId: original.id,
          trackId: original.trackId ?? null,
          reviewAction: "DELETE",
          classAttributes: null,
        });
      }
    }
    return utils.cloneDeep({ SEGMENT: objects });
  }
}
