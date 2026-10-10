import { getProjectIterationsApi, type ProjectIteration } from "@/api/project";

/** 固定二维投影中的样本；id 在所有轮次中保持一致。 */
export interface SaltPoint {
  id: number;
  x: number;
  y: number;
  category: number;
  sampleName: string;
  sliceNo: number;
  confidence: number;
}

/** 向量画布的项目分类，颜色和投影中心在同一快照中固定。 */
export interface SaltCategory {
  id: number;
  name: string;
  color: string;
  count: number;
  center: [number, number];
}

/** 每个圆域的半径使用投影坐标单位，不依赖显示分辨率。 */
export interface SaltAnnotation {
  pointId: number;
  addedRound: number;
  radius: number;
}

/** 一轮训练完成后的选样和覆盖快照，覆盖数量由圆域并集计算。 */
export interface SaltRound {
  roundNo: number;
  annotations: SaltAnnotation[];
  coveredCount: number;
  expandedCount: number;
  contractedCount: number;
}

/** 前端展示模型；未来真实接口应在 API 层转换为该模型。 */
export interface SaltVisualization {
  // 显式来源防止调用方把设计快照误标为服务端实时数据。
  source: "demo";
  categories: SaltCategory[];
  points: SaltPoint[];
  rounds: SaltRound[];
}

const MEDICAL_CATEGORIES: SaltCategory[] = [
  { id: 0, name: "胸部CT", color: "#2f9fe3", count: 320, center: [45, 51] },
  { id: 1, name: "头颈CT", color: "#ff8b28", count: 250, center: [52, 73] },
  { id: 2, name: "腹部CT", color: "#2fb344", count: 270, center: [57, 29] },
  { id: 3, name: "骨骼与关节", color: "#d94b48", count: 210, center: [72, 48] },
  { id: 4, name: "其他影像", color: "#a66cc7", count: 150, center: [29, 34] },
];

/** 为同一项目生成可复现随机序列，刷新和选轮不会改变样本位置。 */
function createRandom(projectCode: string): () => number {
  // 固定种子不使用当前时间；同一项目的截图与回放可以复现。
  let seed =
    [...projectCode].reduce(
      (value, char) => value * 31 + char.charCodeAt(0),
      7,
    ) >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 1) / 4294967297;
  };
}

/** 生成项目级固定样本，刷新与重新进入时保持同一投影。 */
function createPoints(
  projectCode: string,
  categories: SaltCategory[],
): SaltPoint[] {
  const random = createRandom(projectCode);
  let id = 0;
  return categories.flatMap((category) =>
    Array.from({ length: category.count }, () => {
      // 标准正态分量构成类别聚类，少量尾部点用于表现真实数据边界。
      const distance =
        Math.min(2.65, Math.sqrt(-2 * Math.log(random()))) *
        (5.4 + category.id * 0.5);
      const angle = random() * Math.PI * 2;
      const pointId = id++;
      return {
        id: pointId,
        category: category.id,
        x: category.center[0] + Math.cos(angle) * distance * 1.35,
        y: category.center[1] + Math.sin(angle) * distance,
        sampleName: `CT-${projectCode.slice(-4)}-${String(pointId + 1).padStart(5, "0")}`,
        sliceNo: (pointId % 128) + 1,
        confidence: Number((0.78 + random() * 0.215).toFixed(3)),
      };
    }),
  );
}

/** 逐轮增加标注，历史圆域多数扩张、少数收缩；不改变固定投影。 */
function createRounds(points: SaltPoint[]): SaltRound[] {
  const totals = [4, 24, 44, 64];
  // 样本按类别交错排列，前缀选样在初始轮就覆盖三种类别。
  return totals.map((total, roundNo) => {
    const annotations = points.slice(0, total).map((point, index) => {
      const addedRound = totals.findIndex((count) => index < count);
      const baseRadius = 2.4 + (index % 5) * 0.25;
      // 每第八个历史标注收缩，其余扩大，用于说明半径变化并非单调。
      const radius =
        index % 8 === 0
          ? baseRadius - (roundNo - addedRound) * 0.2
          : baseRadius + (roundNo - addedRound) * 0.95;
      return { pointId: point.id, addedRound, radius };
    });
    const previousCount = totals[roundNo - 1] ?? 0;
    const contractedCount = annotations.filter(
      (item, index) => index < previousCount && index % 8 === 0,
    ).length;
    // 使用 some 计算圆域并集，重叠覆盖的样本只统计一次。
    const coveredCount = points.filter((point) =>
      annotations.some((annotation) => {
        const center = points[annotation.pointId]!;
        return (
          Math.hypot(point.x - center.x, point.y - center.y) <=
          annotation.radius
        );
      }),
    ).length;
    return {
      roundNo,
      annotations,
      coveredCount,
      expandedCount: previousCount - contractedCount,
      contractedCount,
    };
  });
}

/** 按项目读取向量快照；开发环境返回设计数据，生产契约未就绪时明确返回空。 */
export async function getSaltVisualizationApi(
  projectCode: string,
): Promise<SaltVisualization | null> {
  // TODO 后端：确认固定投影、选样快照、覆盖半径和实时推送协议后替换此分支。
  // if (!import.meta.env.DEV) return null;
  const categories = MEDICAL_CATEGORIES.map((item) => ({ ...item }));
  const points = createPoints(projectCode, categories);
  return {
    source: "demo",
    categories,
    points,
    rounds: createRounds(points),
  };
}

/** 读取概览轮次；开发设计沿用记录页展示值，生产继续调用已有真实接口。 */
export async function getSaltIterationsApi(
  projectCode: string,
): Promise<ProjectIteration[]> {
  // if (!import.meta.env.DEV) return getProjectIterationsApi(projectCode);
  // 概览仍沿用原学习记录页的十轮指标，不与四轮向量示例混算。
  const accuracy = [63, 66, 78, 82, 88, 93, 95, 95, 95, 95];
  const manual = [5, 4, 3, 4, 4, 5, 4, 2, 2, 1];
  const model = [100, 100, 100, 100, 100, 100, 101, 50, 25, 25];
  return accuracy.map((value, index) => ({
    iterationId: index + 1,
    projectCode,
    runId: 1001 + index,
    roundNo: index + 1,
    modelId: 2001 + index,
    modelVersionNo: `v${index + 1}.0.0`,
    nextModelVersionNo: `v${index + 2}.0.0`,
    status: "COMPLETED",
    accuracy: value,
    accuracyDelta: index ? value - accuracy[index - 1]! : null,
    stopReason: null,
    manualCount: manual[index]!,
    preLabelCount: model[index]!,
  }));
}
