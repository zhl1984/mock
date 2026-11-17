import utils from "@/utils";

/** 骨骼使用固定逻辑坐标，避免画布尺寸变化改写模板数据。 */
export const SKELETON_WIDTH = 800;
export const SKELETON_HEIGHT = 400;
/** 连线的初始颜色与旧草稿空颜色的显示回退保持一致。 */
export const DEFAULT_SKELETON_EDGE_COLOR = "#000000";
export interface SkeletonPoint {
  id: string;
  x: number;
  y: number;
  name: string;
  color: string;
}
export interface SkeletonEdge {
  id: string;
  /** 空字符串表示表单尚未选填，只有两个有效端点才绘制。 */
  startId: string;
  endId: string;
  color: string;
}
export interface SkeletonConfig {
  points: SkeletonPoint[];
  edges: SkeletonEdge[];
  showNames: boolean;
  /** 旧配置缺省为关闭；仅在主动修改同类颜色时同步。 */
  syncPointColors?: boolean;
  syncEdgeColors?: boolean;
}
export type SkeletonPosition = Pick<SkeletonPoint, "x" | "y">;

/** 旧模板无需迁移；首次操作时才写入配置。 */
export function emptySkeleton(): SkeletonConfig {
  return { points: [], edges: [], showNames: true };
}

/** 有限坐标夹紧到画布并保留两位小数，空输入由控件恢复旧值。 */
export function clampSkeletonPosition(
  position: SkeletonPosition,
): SkeletonPosition {
  const clamp = (value: number, max: number) =>
    Math.round(
      Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0)) * 100,
    ) / 100;
  return {
    x: clamp(position.x, SKELETON_WIDTH),
    y: clamp(position.y, SKELETON_HEIGHT),
  };
}

/** 创建时复制标签颜色为独立字段，此后不再跟随标签颜色变化。 */
export function appendSkeletonPoint(
  config: SkeletonConfig,
  position: SkeletonPosition,
  name: string,
  color = "#1677ff",
): SkeletonConfig {
  const point: SkeletonPoint = {
    id: utils.createUUID(),
    ...clampSkeletonPosition(position),
    name,
    color,
  };
  return { ...config, points: [...config.points, point] };
}

/** 表单与拖拽共用入口；同步开启时仅将有效点的颜色修改扩展到其他点。 */
export function changeSkeletonPoint(
  config: SkeletonConfig,
  id: string,
  patch: Partial<Omit<SkeletonPoint, "id">>,
): SkeletonConfig {
  const syncColor =
    config.syncPointColors &&
    patch.color !== undefined &&
    config.points.some((point) => point.id === id);
  return {
    ...config,
    points: config.points.map((point) => {
      if (point.id !== id)
        return syncColor ? { ...point, color: patch.color! } : point;
      const next = { ...point, ...patch };
      return { ...next, ...clampSkeletonPosition(next) };
    }),
  };
}

/** 删除点同时清理引用它的边，避免悬空端点。 */
export function removeSkeletonPoint(
  config: SkeletonConfig,
  id: string,
): SkeletonConfig {
  return {
    ...config,
    points: config.points.filter((point) => point.id !== id),
    edges: config.edges.filter(
      (edge) => edge.startId !== id && edge.endId !== id,
    ),
  };
}

/** 骨骼边为无向边，排除不存在的端点、自连及正反重复。 */
export function canConnectSkeleton(
  config: SkeletonConfig,
  startId: string,
  endId: string,
  exceptId?: string,
): boolean {
  return (
    startId !== endId &&
    [startId, endId].every((id) =>
      config.points.some((point) => point.id === id),
    ) &&
    !config.edges.some(
      (edge) =>
        edge.id !== exceptId &&
        ((edge.startId === startId && edge.endId === endId) ||
          (edge.startId === endId && edge.endId === startId)),
    )
  );
}

/** 画布连线及表单增加边使用同一检查，非法操作不改变草稿。 */
export function appendSkeletonEdge(
  config: SkeletonConfig,
  startId: string,
  endId: string,
): SkeletonConfig {
  if (!canConnectSkeleton(config, startId, endId)) return config;
  return {
    ...config,
    edges: [
      ...config.edges,
      {
        id: utils.createUUID(),
        startId,
        endId,
        color: DEFAULT_SKELETON_EDGE_COLOR,
      },
    ],
  };
}

/** 表单新增未选端点的边，颜色默认黑色，保留ID以便逐项编辑。 */
export function appendEmptySkeletonEdge(
  config: SkeletonConfig,
): SkeletonConfig {
  return {
    ...config,
    edges: [
      ...config.edges,
      {
        id: utils.createUUID(),
        startId: "",
        endId: "",
        color: DEFAULT_SKELETON_EDGE_COLOR,
      },
    ],
  };
}

/** 允许暂未选填的端点；校验通过后按开关同步同类颜色，非法编辑不影响任何边。 */
export function changeSkeletonEdge(
  config: SkeletonConfig,
  id: string,
  patch: Partial<Omit<SkeletonEdge, "id">>,
): SkeletonConfig {
  const edge = config.edges.find((item) => item.id === id);
  if (!edge) return config;
  const next = { ...edge, ...patch };
  if (
    [next.startId, next.endId].some(
      (endpoint) =>
        endpoint !== "" &&
        !config.points.some((point) => point.id === endpoint),
    )
  )
    return config;
  if (
    next.startId &&
    next.endId &&
    !canConnectSkeleton(config, next.startId, next.endId, id)
  )
    return config;
  return {
    ...config,
    edges: config.edges.map((item) => {
      if (item.id === id) return next;
      return config.syncEdgeColors && patch.color !== undefined
        ? { ...item, color: patch.color }
        : item;
    }),
  };
}

/** 为表单增加边寻找首个尚未连接的点对，全部已连接时禁用。 */
export function nextSkeletonConnection(
  config: SkeletonConfig,
): [string, string] | null {
  for (let i = 0; i < config.points.length; i++) {
    for (let j = i + 1; j < config.points.length; j++) {
      const start = config.points[i]!.id,
        end = config.points[j]!.id;
      if (canConnectSkeleton(config, start, end)) return [start, end];
    }
  }
  return null;
}

/** 存储/JSON边界拒绝损坏结构，不静默丢弃模板已有配置。 */
export function isSkeletonConfig(value: unknown): value is SkeletonConfig {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<SkeletonConfig>;
  const color = (value: unknown) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  if (
    typeof data.showNames !== "boolean" ||
    (data.syncPointColors !== undefined &&
      typeof data.syncPointColors !== "boolean") ||
    (data.syncEdgeColors !== undefined &&
      typeof data.syncEdgeColors !== "boolean") ||
    !Array.isArray(data.points) ||
    !Array.isArray(data.edges)
  )
    return false;
  if (
    !data.points.every(
      (point) =>
        point &&
        typeof point.id === "string" &&
        point.id &&
        typeof point.name === "string" &&
        color(point.color) &&
        Number.isFinite(point.x) &&
        point.x >= 0 &&
        point.x <= SKELETON_WIDTH &&
        Number.isFinite(point.y) &&
        point.y >= 0 &&
        point.y <= SKELETON_HEIGHT,
    )
  )
    return false;
  if (new Set(data.points.map((point) => point.id)).size !== data.points.length)
    return false;
  const ids = new Set(data.points.map((point) => point.id));
  const pairs = new Set<string>();
  const edgeIds = new Set<string>();
  return data.edges.every((edge) => {
    if (
      !edge ||
      typeof edge.id !== "string" ||
      !edge.id ||
      edgeIds.has(edge.id) ||
      (edge.color !== "" && !color(edge.color)) ||
      (edge.startId !== "" && !ids.has(edge.startId)) ||
      (edge.endId !== "" && !ids.has(edge.endId))
    )
      return false;
    edgeIds.add(edge.id);
    // 空白或仅填一端的行不是完整连接，不参与无向边重复判断。
    if (!edge.startId || !edge.endId) return true;
    if (edge.startId === edge.endId) return false;
    const key = JSON.stringify([edge.startId, edge.endId].sort());
    if (pairs.has(key)) return false;
    pairs.add(key);
    return true;
  });
}
