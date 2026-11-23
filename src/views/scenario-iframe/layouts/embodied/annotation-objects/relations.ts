import type { ObjectRecord, SegmentRange } from "./types";

/** 索引只保存关联依赖，不捕获名称、属性表单或几何快照。 */
type RelationNode = Pick<
  ObjectRecord,
  "key" | "labelId" | "trackId" | "relationRootId"
> & {
  frameId?: number;
  time?: number;
};
export interface RelationCandidates {
  /** 根自身无选择；成员始终直接显示最终根，不展示中间链。 */
  selected?: string;
  options: readonly string[];
}
type LabelRoots = Map<number | null, string[]>;

/** 未关联对象各自独立，不能把所有 null 视为同一实体。 */
export function trackKey(item: Pick<ObjectRecord, "key" | "trackId">): string {
  return item.trackId === null ? `object:${item.key}` : `track:${item.trackId}`;
}

/** 按标签收集根身份，分组只在构建或切换片段时执行。 */
function addRoot(groups: LabelRoots, node: RelationNode) {
  const roots = groups.get(node.labelId) ?? [];
  roots.push(node.key);
  groups.set(node.labelId, roots);
}

/**
 * 全样本根和帧占用一次建索引；当前片段候选按范围缓存。
 * 依赖变化时由数据模型整体替换实例，避免缓存引用过期表单。
 * 根解析为线性遍历，候选仅扫描同标签根及迁移帧上的占用。
 */
export class RelationIndex {
  private nodes = new Map<string, RelationNode>();
  private roots = new Map<string, string>();
  private members = new Map<string, string[]>();
  private orderedRoots: RelationNode[] = [];
  private frameRoots = new Map<
    number | null,
    Map<number | undefined, Map<string, number>>
  >();
  private range: SegmentRange | null | undefined;
  private candidates: ReadonlyMap<string, RelationCandidates> = new Map();

  /**
   * 先按标签和实体分组解析根，再一次建立成员、标签根和帧占用映射。
   * 非空 trackId 的根同样可以被选择，不能按 trackId 有无过滤候选。
   */
  constructor(items: ObjectRecord[]) {
    const groups = new Map<string, RelationNode[]>();
    for (const item of items) {
      const node = {
        key: item.key,
        labelId: item.labelId,
        trackId: item.trackId,
        relationRootId: item.relationRootId,
        frameId: item.meta.frameIndex,
        time: item.meta.time,
      };
      this.nodes.set(node.key, node);
      const groupKey = JSON.stringify([node.labelId, trackKey(node)]);
      const group = groups.get(groupKey) ?? [];
      group.push(node);
      groups.set(groupKey, group);
    }
    for (const group of groups.values()) this.resolveGroup(group);
    for (const node of this.nodes.values()) {
      const root = this.rootKey(node.key);
      const members = this.members.get(root) ?? [];
      members.push(node.key);
      this.members.set(root, members);
      if (root === node.key && node.frameId !== undefined)
        this.orderedRoots.push(node);
      const frames = this.frameRoots.get(node.labelId) ?? new Map();
      const roots = frames.get(node.frameId) ?? new Map<string, number>();
      roots.set(root, (roots.get(root) ?? 0) + 1);
      frames.set(node.frameId, roots);
      this.frameRoots.set(node.labelId, frames);
    }
    this.orderedRoots.sort((a, b) => a.frameId! - b.frameId!);
  }

  /** Map 查父加路径压缩，长链和环均只遍历一次；历史轨迹回退到最早根。 */
  private resolveGroup(group: RelationNode[]) {
    const nodes = new Map(group.map((node) => [node.key, node]));
    const explicit = group.filter((node) => node.relationRootId === null);
    // 根删除、切标签或保存后身份变化时，在当前实体内恢复根，不跨标签引用。
    const fallback = (explicit.length ? explicit : group).reduce(
      (first, node) =>
        (node.frameId ?? Infinity) < (first.frameId ?? Infinity) ? node : first,
    ).key;
    for (const node of group) {
      const path = new Set<string>();
      let current: RelationNode | undefined = node;
      let root = fallback;
      while (current && !path.has(current.key)) {
        // 已解析路径直接复用；局部 visited 同时保护历史数据中的异常环。
        const cached = this.roots.get(current.key);
        if (cached !== undefined) {
          root = cached;
          break;
        }
        path.add(current.key);
        if (current.relationRootId === null) {
          root = current.key;
          break;
        }
        current =
          typeof current.relationRootId === "string"
            ? nodes.get(current.relationRootId)
            : undefined;
      }
      for (const key of path) this.roots.set(key, root);
    }
  }

  /** 全量场景回显仅比较关联依赖；坐标或表单变化不淘汰索引。 */
  matches(items: ObjectRecord[]): boolean {
    return (
      items.length === this.nodes.size &&
      items.every((item) => {
        const old = this.nodes.get(item.key);
        return (
          old !== undefined &&
          old.labelId === item.labelId &&
          old.trackId === item.trackId &&
          old.relationRootId === item.relationRootId &&
          Object.is(old.frameId, item.meta.frameIndex) &&
          Object.is(old.time, item.meta.time)
        );
      })
    );
  }

  /** 查询已解析根，不在调用方重复扫描全样本。 */
  rootKey(key: string): string {
    return this.roots.get(key) ?? key;
  }

  /** 根改关联携带后续对象；普通成员只迁移自己。 */
  movingKeys(key: string): readonly string[] {
    return this.rootKey(key) === key ? (this.members.get(key) ?? [key]) : [key];
  }

  /** 由帧占用索引排除冲突；当前成员已占用的那一个位置允许保留原根。 */
  private blockedRoots(current: RelationNode): Set<string> {
    const moving = this.movingKeys(current.key);
    const frames = new Set(moving.map((key) => this.nodes.get(key)?.frameId));
    const occupied = this.frameRoots.get(current.labelId);
    const ownRoot = this.rootKey(current.key);
    const blocked = new Set([current.key]);
    for (const frame of frames) {
      for (const [root, count] of occupied?.get(frame) ?? []) {
        // 根携带全部成员；单成员移动时忽略自身，但不能忽略同帧的其他成员。
        if (root !== ownRoot || (ownRoot !== current.key && count > 1))
          blocked.add(root);
      }
    }
    return blocked;
  }

  /** 只扫描同标签根；既用于下拉，也作为关联操作的最终合法性检查。 */
  optionKeys(key: string, roots?: readonly string[]): readonly string[] {
    const current = this.nodes.get(key);
    // 迟到的选择事件可能引用已经删除的对象，此时不产生任何候选。
    if (!current || current.frameId === undefined) return [];
    const blocked = this.blockedRoots(current);
    return (
      roots ??
      this.orderedRoots
        .filter((node) => node.labelId === current.labelId)
        .map((node) => node.key)
    ).filter(
      (root) =>
        !blocked.has(root) && this.nodes.get(root)!.frameId! < current.frameId!,
    );
  }

  /** 按实际帧排序并累积同标签根，只计算当前片段对象；相同范围复用结果。 */
  forRange(
    range: SegmentRange | null,
  ): ReadonlyMap<string, RelationCandidates> {
    if (
      this.range !== undefined &&
      this.range?.start === range?.start &&
      this.range?.end === range?.end
    )
      return this.candidates;
    // 只排序实际标注对象；时间范围决定显示，帧号决定候选先后。
    const inside = [...this.nodes.values()]
      .filter(
        (node) =>
          range !== null &&
          typeof node.time === "number" &&
          node.time >= range.start &&
          node.time <= range.end,
      )
      .sort((a, b) => (a.frameId ?? Infinity) - (b.frameId ?? Infinity));
    const pools: LabelRoots = new Map();
    const result = new Map<string, RelationCandidates>();
    let cursor = 0;
    for (const node of inside) {
      // 游标跨过的是实际根对象，空白帧和片段边界都不参与遍历。
      while (
        node.frameId !== undefined &&
        cursor < this.orderedRoots.length &&
        this.orderedRoots[cursor]!.frameId! < node.frameId
      ) {
        addRoot(pools, this.orderedRoots[cursor++]!);
      }
      result.set(node.key, {
        selected:
          this.rootKey(node.key) === node.key
            ? undefined
            : this.rootKey(node.key),
        options: this.optionKeys(node.key, pools.get(node.labelId) ?? []),
      });
    }
    this.range = range ? { ...range } : null;
    this.candidates = result;
    return result;
  }
}

/** 纯调用入口用于独立数据校验；渲染和批量处理应复用同一个索引。 */
export function relationOptions(items: ObjectRecord[], current: ObjectRecord) {
  const index = new RelationIndex(items);
  const names = new Map(items.map((item) => [item.key, item.name]));
  return index
    .optionKeys(current.key)
    .map((key) => ({ value: key, label: names.get(key) ?? key }));
}

/** 根保持空选择，后续成员显示根身份，避免反向互选。 */
export function selectedRelation(
  items: ObjectRecord[],
  current: ObjectRecord,
): string | undefined {
  const root = new RelationIndex(items).rootKey(current.key);
  return root === current.key ? undefined : root;
}
