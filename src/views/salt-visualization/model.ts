import text from "@/locales/messages/salt";
import { thumbnail } from "./thumbnail";
import { stagedSelection } from "./sampling";

export const dimensions = [
  {
    key: "weather",
    label: text.weather,
    values: ["晴", "阴", "雨", "雾", "雪"],
  },
  {
    key: "timeOfDay",
    label: text.timeOfDay,
    values: ["清晨", "上午", "下午", "傍晚", "夜间"],
  },
  {
    key: "roadType",
    label: text.roadType,
    values: ["城市道路", "高速道路", "乡村道路", "路口", "隧道"],
  },
  {
    key: "lighting",
    label: text.lighting,
    values: ["光照充足", "弱光", "逆光", "人工照明", "明暗交替"],
  },
  {
    key: "vehicleDensity",
    label: text.vehicleDensity,
    values: ["低", "中", "高"],
  },
  {
    key: "trafficAccident",
    label: text.trafficAccident,
    values: ["无", "轻微", "一般", "重大", "特大"],
  },
] as const;
export type Dimension = (typeof dimensions)[number]["key"];
export type Filters = Record<Dimension, string[]>;
export interface ClipSample {
  id: string;
  description: string;
  weather: string;
  timeOfDay: string;
  roadType: string;
  lighting: string;
  vehicleDensity: string;
  trafficAccident: string;
  frameCount: number;
  durationSec: number;
  thumbnailUrl: string;
  x: number;
  y: number;
  clusterId: number;
}
export interface Circle {
  sampleId: string;
  x: number;
  y: number;
  radius2D: number;
}
export interface SampleSnapshot {
  selectionScore: number | null;
  reasons: string[];
  status: "candidate" | "annotated";
}
export interface RoundSnapshot {
  round: number;
  modelVersion: string;
  newlySelectedIds: string[];
  annotatedIds: string[];
  samples: Record<string, SampleSnapshot>;
  coverageCircles: Circle[];
}
export const palette = ["#719CFF", "#45C8B0", "#C79BFA", "#F0C46D", "#E58FAD"];
export const centers = [
  [-180, -110],
  [180, -110],
  [180, 110],
  [-180, 110],
  [0, 0],
];
/** 固定种子PRNG，仅数据初始化使用，不受筛选、轮次或重绘影响。 */
export function randomSource(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
/** 创建独立筛选对象，避免调用者共享可变数组。 */
export function emptyFilters(): Filters {
  return {
    weather: [],
    timeOfDay: [],
    roadType: [],
    lighting: [],
    vehicleDensity: [],
    trafficAccident: [],
  };
}
/** 天气局部簇与全域过渡样本构成饱满椭圆；固定种子可复现。 */
export function createSamples(seed = 20261010): ClipSample[] {
  const rand = randomSource(seed);
  // 独立随机流避免新增标签改变既有样本点位及选样快照。
  const accidentRand = randomSource(seed ^ 0x53414c54);
  return Array.from({ length: 10000 }, (_, index) => {
    const cluster = index % 5;
    const center = centers[cluster]!;
    // 宽幅局部簇与全域过渡点混合，避免细长分支形成四向空洞。
    const bridge = rand() < 0.2;
    let x: number, y: number;
    if (bridge) {
      const angle = rand() * Math.PI * 2;
      const radius = Math.sqrt(rand());
      x = Math.cos(angle) * radius * 280;
      y = Math.sin(angle) * radius * 195;
    } else {
      // 拒绝采样而非裁切坐标，避免椭圆边缘堆成一圈。
      do {
        const angle = rand() * Math.PI * 2;
        const spread = Math.sqrt(-2 * Math.log(Math.max(0.001, rand())));
        x = center[0]! + Math.cos(angle) * spread * 78;
        y = center[1]! + Math.sin(angle) * spread * 62;
      } while ((x / 280) ** 2 + (y / 195) ** 2 > 1);
    }
    const weather = dimensions[0].values[cluster]!;
    const timeOfDay = dimensions[1].values[Math.floor(rand() * 5)]!;
    const roadType = dimensions[2].values[Math.floor(rand() * 5)]!;
    const lighting =
      timeOfDay === "夜间"
        ? rand() > 0.5
          ? "人工照明"
          : "弱光"
        : dimensions[3].values[Math.floor(rand() * 5)]!;
    const vehicleDensity = dimensions[4].values[Math.floor(rand() * 3)]!;
    // 演示数据以无事故为主；权重仅用于原型展示，不代表真实发生率。
    const accidentRoll = accidentRand();
    const accidentIndex = [0.8, 0.9, 0.96, 0.99, 1].findIndex(
      (limit) => accidentRoll < limit,
    );
    const trafficAccident = dimensions[5].values[accidentIndex]!;
    const frameCount = 80 + Math.floor(rand() * 321);
    const sample: ClipSample = {
      id: `CLIP_${String(index + 1).padStart(6, "0")}`,
      x,
      y,
      clusterId: cluster,
      weather,
      timeOfDay,
      roadType,
      lighting,
      vehicleDensity,
      trafficAccident,
      frameCount,
      durationSec: Number((frameCount / 10).toFixed(1)),
      description: `${timeOfDay}，${weather}天，车辆在${roadType}行驶。${lighting}环境，车辆密度${vehicleDensity}，观察周边交通参与者与道路边界。`,
      thumbnailUrl: "",
    };
    sample.thumbnailUrl = thumbnail(sample, index);
    return sample;
  });
}
/** 每轮生成完整快照；未来理由不写入当前记录，回退无需逆向撤销。 */
export function createSnapshots(samples: ClipSample[]): RoundSnapshot[] {
  const countRandom = randomSource(20261015);
  const roundCounts = Array.from(
    { length: 10 },
    () => 80 + Math.floor(countRandom() * 21),
  );
  const selectionOrder = stagedSelection(
    samples,
    roundCounts,
    randomSource(20261016),
  );
  // 独立随机流为每个选样点分配固定尺度，重绘和轮次切换不重新抽样。
  const coverageRandom = randomSource(20261014);
  const radiusFactors = selectionOrder.map(
    () => 0.45 + coverageRandom() * 1.05,
  );
  // 用全量点到各选样中心的加权最近距离校准Mock末轮覆盖目标。
  // 95%分位数决定几何半径，页面覆盖率仍按圆域实时计算。
  const distances = samples
    .map((sample) => {
      let nearest = Infinity;
      selectionOrder.forEach((center, index) => {
        nearest = Math.min(
          nearest,
          Math.hypot(sample.x - center.x, sample.y - center.y) /
            radiusFactors[index]!,
        );
      });
      return nearest;
    })
    .sort((a, b) => a - b);
  const finalRadius = distances[Math.ceil(samples.length * 0.95) - 1]!;
  return Array.from({ length: 10 }, (_, round) => {
    const previousCount = roundCounts
      .slice(0, round)
      .reduce((sum, count) => sum + count, 0);
    const count = previousCount + roundCounts[round]!;
    const chosen = selectionOrder.slice(0, count);
    const annotated = new Set(chosen.map((s) => s.id));
    const records: RoundSnapshot["samples"] = {};
    samples.forEach((sample, index) => {
      records[sample.id] = {
        status: annotated.has(sample.id) ? "annotated" : "candidate",
        selectionScore: annotated.has(sample.id)
          ? Number((0.66 + ((index * 17 + round * 7) % 32) / 100).toFixed(2))
          : null,
        reasons: annotated.has(sample.id)
          ? [
              text.reasons[(index + round) % 4]!,
              text.reasons[(index + round + 1) % 4]!,
            ]
          : [],
      };
    });
    return {
      round,
      modelVersion: `salt-mock-1.${round}`,
      annotatedIds: chosen.map((s) => s.id),
      newlySelectedIds: chosen.slice(previousCount).map((s) => s.id),
      samples: records,
      coverageCircles: chosen.map((sample, index) => ({
        sampleId: sample.id,
        x: sample.x,
        y: sample.y,
        // 固定中心、半径只增不减，确保累计并集严格包含上一轮。
        radius2D:
          finalRadius *
          (0.25 + (0.75 * round) / (roundCounts.length - 1)) *
          radiusFactors[index]!,
      })),
    };
  });
}
export const samples = createSamples();
export const snapshots = createSnapshots(samples);
export const sampleById = new Map(samples.map((s) => [s.id, s]));
