import { generateId } from "@/utils/id";
import type { ScenarioIframeLabel } from "@/views/scenario-iframe/api";
import utils from "@/utils";
import type {
  BaselineObject,
  DisplayUpdate,
  ObjectMeta,
  ObjectRecord,
  SegmentRange,
  StoredObject,
} from "./types";
import { RelationIndex } from "./relations";
import { nameIssue } from "./validation";

/** 入站仅做结构保护；必填、唯一性和业务合法性留到编辑/提交。 */
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
/**
 * 绘制 JSON 不作任何几何假设；只读取已有业务字段。
 * 保留未知绘制字段供收集使用，不能按矩形坐标形状做结构裁剪。
 */
function readObject(value: unknown): StoredObject | null {
  const raw = record(value);
  if (
    !raw ||
    (raw.id != null && typeof raw.id !== "string" && typeof raw.id !== "number")
  )
    return null;
  // 旧元信息不再属于标签属性，历史基准和删除覆盖也必须保持纯属性结构。
  const attributes = utils.cloneDeep(record(raw.labelAttributes));
  if (attributes) delete attributes._meta;
  return {
    ...utils.cloneDeep(raw),
    id: raw.id ?? undefined,
    name: typeof raw.name === "string" ? raw.name : null,
    labelId: typeof raw.labelId === "number" ? raw.labelId : null,
    labelAttributes: attributes,
    trackId: typeof raw.trackId === "string" ? raw.trackId : null,
    classAttributes: utils.cloneDeep(record(raw.classAttributes)),
    source: typeof raw.source === "string" ? raw.source : undefined,
    reviewAction:
      typeof raw.reviewAction === "string" ? raw.reviewAction : null,
  };
}
/**
 * 分离保留元信息和动态属性，不在同步阶段执行业务必填校验。
 * 初始化可从 FRAME 分组补充帧归属；场景对象使用顶层 frameId。
 * 时间仅从 frontObject.time 读取，不根据帧率推算。
 */
function objectRecord(
  key: string,
  object: StoredObject,
  frameId?: number,
): ObjectRecord {
  const values = { ...object.labelAttributes };
  delete values._meta;
  const front = record(object.classAttributes?.frontObject);
  const rawMeta = { time: front?.time, frameId: object.frameId };
  const meta: ObjectMeta = {};
  if (typeof front?.frameIndex === "number") meta.frameIndex = front.frameIndex;
  if (typeof rawMeta.time === "number") meta.time = rawMeta.time;
  if (typeof rawMeta.frameId === "number") meta.frameId = rawMeta.frameId;
  else if (frameId !== undefined) meta.frameId = frameId;
  else delete meta.frameId;
  return {
    key,
    name: object.name ?? "",
    labelId: object.labelId,
    trackId: object.trackId ?? null,
    relationRootId:
      typeof front?.relationRootId === "string" ||
      front?.relationRootId === null
        ? front.relationRootId
        : undefined,
    values,
    meta,
    annotations: [{ id: key, drawing: object }],
  };
}

/** 场景绘图快照和表单缓存分开，回显同步只替换绘制数据。 */
export class AnnotationObjects {
  private objects: ObjectRecord[] = [];
  private originals: BaselineObject[] = [];
  private latest: ObjectRecord[] | null = null;
  private pendingChanges: unknown[] = [];
  private initializedFrames: number[] = [];
  private relationIndex: RelationIndex | null = null;
  ready = false;
  /** 清空独立样本的基准、缓冲和编辑结果。 */
  reset() {
    this.relationIndex = null;
    this.objects = [];
    this.originals = [];
    this.latest = null;
    this.pendingChanges = [];
    this.initializedFrames = [];
    this.ready = false;
  }
  /**
   * 初始化直接读取 FRAME；先到的绘图快照稍后叠加，不丢本地几何变化。
   * 历史接口 ID 建立保存基准，不能用新绘图的临时 ID 推断数据库身份。
   * 解析完整成功后才替换数据，结构错误不解除初始化等待。
   */
  initialize(payload: unknown): boolean {
    const raw = record(payload);
    const frames = payload === null ? [] : raw?.FRAME;
    if (!Array.isArray(frames)) return false;
    const originals: BaselineObject[] = [];
    const objects: ObjectRecord[] = [];
    const keys = new Set<string>();
    const frameIds: number[] = [];
    for (const frame of frames) {
      const row = record(frame);
      if (
        !row ||
        typeof row.frameId !== "number" ||
        !Array.isArray(row.objects)
      )
        return false;
      frameIds.push(row.frameId);
      for (const value of row.objects) {
        const object = readObject(value);
        if (!object || object.id == null) return false;
        const key = String(object.id);
        if (keys.has(key)) return false;
        keys.add(key);
        originals.push({ key, frameId: row.frameId, original: object });
        if (object.reviewAction !== "DELETE")
          objects.push(objectRecord(key, object, row.frameId));
      }
    }
    this.originals = originals;
    this.initializedFrames = frameIds;
    this.objects = objects;
    this.relationIndex = null;
    this.ready = true;
    if (this.latest) this.applySnapshot(this.latest);
    for (const change of this.pendingChanges) this.sync(change);
    this.pendingChanges = [];
    return true;
  }
  /** 日常同步按 annotation 身份增删改；显式 annotations 保留兼容全量入口。 */
  sync(payload: unknown): boolean {
    const raw = record(payload);
    if (raw && !Array.isArray(raw.annotations)) {
      const annotation = record(raw.annotation);
      // 新协议直接携带对象；保留旧包装读取，便于存量场景过渡。
      const entry =
        annotation && annotation.id != null
          ? { annotationId: String(annotation.id), annotation }
          : annotation;
      if (
        !entry ||
        typeof entry.annotationId !== "string" ||
        !["add", "update", "delete"].includes(String(raw.action))
      )
        return false;
      const drawing =
        raw.action === "delete" ? null : readObject(entry.annotation);
      if (raw.action !== "delete" && !drawing) return false;
      // 查询完成前保留事件顺序，初始化后只修改对应记录。
      if (!this.ready) {
        this.pendingChanges.push(utils.cloneDeep(payload));
        return true;
      }
      const id = entry.annotationId;
      const old = this.objects.find((item) =>
        item.annotations.some((annotation) => annotation.id === id),
      );
      if (raw.action === "delete") {
        if (old) this.relationIndex = null;
        this.objects = this.objects
          .map((item) => ({
            ...item,
            annotations: item.annotations.filter(
              (annotation) => annotation.id !== id,
            ),
          }))
          .filter((item) => item.annotations.length > 0);
      } else if (drawing) {
        const incoming = objectRecord(id, drawing);
        if (!old) {
          // 未知 update 不隐式创建，避免迟到消息恢复已删除的对象。
          if (raw.action === "update") return false;
          this.objects.push(incoming);
          this.relationIndex = null;
        } else {
          // 只有帧或时间改变才影响候选；拖动缩放仍沿用关联缓存。
          if (
            !Object.is(old.meta.frameIndex, incoming.meta.frameIndex) ||
            !Object.is(old.meta.time, incoming.meta.time)
          )
            this.relationIndex = null;
          old.meta = incoming.meta;
          old.annotations = old.annotations.map((annotation) =>
            annotation.id === id ? incoming.annotations[0]! : annotation,
          );
        }
      }
      return true;
    }
    if (!raw || !Array.isArray(raw.annotations)) return false;
    const entries: ObjectRecord[] = [];
    const ids = new Set<string>();
    for (const value of raw.annotations) {
      const annotation = record(value);
      if (
        !annotation ||
        typeof annotation.annotationId !== "string" ||
        ids.has(annotation.annotationId)
      )
        return false;
      const object = readObject(annotation.annotation);
      if (!object) return false;
      ids.add(annotation.annotationId);
      if (object.reviewAction !== "DELETE")
        entries.push(objectRecord(annotation.annotationId, object));
    }
    this.latest = entries;
    if (this.ready) this.applySnapshot(entries);
    return true;
  }
  /**
   * 不从回传的业务旧值覆盖面板编辑，仅更新存活关系、几何与帧时间。
   * 按已有关联归并子标注，避免一对多时把一个对象拆成多张卡片。
   * 原快照不再出现的子标注移除，最后一个子标注移除才删除对象。
   */
  private applySnapshot(entries: ObjectRecord[]) {
    const grouped = new Map<string, ObjectRecord>();
    for (const entry of entries) {
      const old = this.objects.find((item) =>
        item.annotations.some((drawing) => drawing.id === entry.key),
      );
      const key = old?.key ?? entry.key;
      const existing = grouped.get(key);
      if (existing) {
        existing.annotations.push(...entry.annotations);
        continue;
      }
      grouped.set(
        key,
        old
          ? {
              ...old,
              // 时间和帧归属由完整快照决定，缺失时暴露校验错误，不沿用旧帧。
              meta: entry.meta,
              annotations: [...entry.annotations],
            }
          : entry,
      );
    }
    this.objects = [...grouped.values()];
    if (this.relationIndex && !this.relationIndex.matches(this.objects))
      this.relationIndex = null;
  }
  /** 关联依赖变化才惰性重建，普通表单编辑复用同一个索引。 */
  relations(): RelationIndex {
    return (this.relationIndex ??= new RelationIndex(this.objects));
  }
  /** 业务数据对组件只暴露独立快照，防止模板意外修改历史。 */
  items(): ObjectRecord[] {
    return utils.cloneDeep(this.objects);
  }
  /** 收集使用独立历史基准，切换片段不影响其内容。 */
  baseline(): BaselineObject[] {
    return utils.cloneDeep(this.originals);
  }
  /** 空帧也是保存范围的一部分，不能仅从仍有对象的帧推导分组。 */
  frameIds(): number[] {
    return [...this.initializedFrames];
  }
  /** 精确按秒筛选，不使用帧率或绘制信息推断缺少的时间。 */
  visible(range: SegmentRange | null): ObjectRecord[] {
    return range
      ? this.items().filter(
          (item) =>
            typeof item.meta.time === "number" &&
            item.meta.time >= range.start &&
            item.meta.time <= range.end,
        )
      : [];
  }
  /** 名称由场景生成；面板仅校验去空白后的必填和全样本唯一性。 */
  nameIssue(key: string, name: string): "required" | "duplicate" | null {
    return nameIssue(this.objects, key, name);
  }
  /** 本地输入允许未完成值，暂存保留；调用方决定是否同步可展示名称。 */
  edit(key: string, changes: Partial<Pick<ObjectRecord, "name" | "values">>) {
    this.objects = this.objects.map((item) =>
      item.key === key ? { ...item, ...utils.cloneDeep(changes) } : item,
    );
  }
  /** 标签切换只清空关联和动态属性，元信息、名称及绘制身份保持。 */
  selectLabel(key: string, labelId: number) {
    if (
      !this.objects.some((item) => item.key === key && item.labelId !== labelId)
    )
      return;
    this.relationIndex = null;
    this.objects = this.objects.map((item) =>
      item.key === key && item.labelId !== labelId
        ? { ...item, labelId, trackId: null, relationRootId: null, values: {} }
        : item,
    );
  }
  /**
   * 关联只复制当前对象属性；根改关联时后续成员一并重定向。
   * 普通成员改关联只影响自己，根不反向关联成员。
   * 后续成员只变方向与轨迹，不重新复制其属性或合并绘图。
   */
  associate(key: string, targetKey: string | null): boolean {
    const current = this.objects.find((item) => item.key === key);
    if (!current) return false;
    if (targetKey === null) {
      this.relationIndex = null;
      this.objects = this.objects.map((item) =>
        item.key === key
          ? { ...item, trackId: generateId(), relationRootId: null }
          : item,
      );
      return true;
    }
    const relations = this.relations();
    if (!relations.optionKeys(key).includes(targetKey)) return false;
    const target = this.objects.find((item) => item.key === targetKey)!;
    // 重复选择已有根不再次覆盖当前对象的独立属性编辑。
    if (relations.rootKey(key) === target.key) return true;
    const moving = new Set(relations.movingKeys(key));
    const trackId = target.trackId ?? generateId();
    this.objects = this.objects.map((item) =>
      moving.has(item.key) || relations.rootKey(item.key) === target.key
        ? {
            ...item,
            trackId,
            relationRootId: item.key === target.key ? null : target.key,
            values:
              item.key === key ? utils.cloneDeep(target.values) : item.values,
          }
        : item,
    );
    this.relationIndex = null;
    return true;
  }
  /** Build one update for the edited drawing; never broadcast related objects. */
  displayUpdate(
    item: ObjectRecord,
    label: ScenarioIframeLabel,
  ): DisplayUpdate | undefined {
    const annotation = item.annotations.find((entry) => entry.id === item.key);
    if (!annotation) return undefined;
    const drawing = utils.cloneDeep(annotation.drawing);
    const front = record(drawing.classAttributes?.frontObject);
    // Preserve scene identity and geometry; apply the current local form.
    return {
      annotationId: annotation.id,
      action: "update",
      annotation: {
        ...drawing,
        id: drawing.id ?? annotation.id,
        name: item.name.trim(),
        labelId: label.labelId,
        labelName: label.labelName,
        trackId: item.trackId,
        labelAttributes: utils.cloneDeep(item.values),
        classAttributes: {
          ...drawing.classAttributes,
          frontObject: { ...front, color: label.labelColor },
        },
      },
    };
  }
}
