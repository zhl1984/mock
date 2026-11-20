import { readMockStorage, writeMockStorage } from "./mock-storage";

/** 简化场景表单；独立于生产场景的标注配置契约。 */
export interface ScenarioDesignInput {
  name: string;
  description: string;
}

/** 场景列表的基础信息及四项关联数量，后续由新场景接口提供。 */
export interface ScenarioDesign extends ScenarioDesignInput {
  id: number;
  dataAssetCount: number;
  projectCount: number;
  generationTaskCount: number;
  generationModelCount: number;
}

// UI 设计 mock 仅服务场景列表及新增页；不调用或替换生产场景 API。
const STORAGE_KEY = "scenario-design-v1";
/** 场景列表与下次创建编号一起保存，删除后重开页面也不复用资源 ID。 */
interface ScenarioSnapshot {
  list: ScenarioDesign[];
  nextId: number;
}
const initialScenarios: ScenarioDesign[] = [
  {
    id: 1,
    name: "自动驾驶",
    description: "道路环境感知与自动驾驶数据生产",
    dataAssetCount: 24,
    projectCount: 8,
    generationTaskCount: 16,
    generationModelCount: 3,
  },
  {
    id: 2,
    name: "医学影像",
    description: "医学影像数据处理与辅助诊断",
    dataAssetCount: 12,
    projectCount: 4,
    generationTaskCount: 6,
    generationModelCount: 2,
  },
  // 与项目场景类型顺序一致；新增类别暂无关联资源，保留独立空工作台。
  ...[
    {
      name: "具身智能",
      description: "机器人操作视频、动作片段与画面对象标注",
    },
    {
      name: "智能制造",
      description: "工业缺陷检测与生产设备状态识别",
    },
    {
      name: "集成电路",
      description: "芯片与晶圆图像缺陷检测和分类",
    },
    {
      name: "生命科学",
      description: "细胞、组织与生物实验影像标注",
    },
    {
      name: "遥感测绘",
      description: "遥感影像地物识别与地理信息标注",
    },
    {
      name: "轨道交通",
      description: "轨道设施巡检与行车环境感知",
    },
    {
      name: "低空经济",
      description: "无人机航拍影像识别与低空环境感知",
    },
    {
      name: "其他",
      description: "其他业务场景的数据处理与标注",
    },
  ].map((item, index) => ({
    ...item,
    id: index + 3,
    dataAssetCount: 0,
    projectCount: 0,
    generationTaskCount: 0,
    generationModelCount: 0,
  })),
];

/** 校验持久化 mock 数据，损坏时明确报错而非伪装业务成功。 */
function isScenario(value: unknown): value is ScenarioDesign {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const counts = [
    item.dataAssetCount,
    item.projectCount,
    item.generationTaskCount,
    item.generationModelCount,
  ];
  return (
    typeof item.id === "number" &&
    Number.isInteger(item.id) &&
    typeof item.name === "string" &&
    typeof item.description === "string" &&
    counts.every(
      (count) =>
        typeof count === "number" && Number.isInteger(count) && count >= 0,
    )
  );
}

/** 同时接受旧列表与新版快照，迁移后保留删除前的编号高水位。 */
function isSnapshot(
  value: unknown,
): value is ScenarioSnapshot | ScenarioDesign[] {
  if (Array.isArray(value)) return value.every(isScenario);
  if (typeof value !== "object" || value === null) return false;
  const snapshot = value as Partial<ScenarioSnapshot>;
  return (
    Array.isArray(snapshot.list) &&
    snapshot.list.every(isScenario) &&
    typeof snapshot.nextId === "number" &&
    Number.isSafeInteger(snapshot.nextId) &&
    snapshot.nextId > Math.max(3, ...snapshot.list.map((item) => item.id))
  );
}

/** 读取本地场景，兼容旧会话列表；空列表不恢复预置数据。 */
async function readSnapshot(): Promise<ScenarioSnapshot> {
  const stored = await readMockStorage(STORAGE_KEY, isSnapshot);
  if (stored && !Array.isArray(stored)) return stored;
  const list = stored ?? initialScenarios.map((item) => ({ ...item }));
  return { list, nextId: Math.max(3, ...list.map((item) => item.id)) + 1 };
}

/** 查询持久化场景快照，关闭会话或重启项目后继续读取用户操作。 */
export async function getScenarioDesignListApi(): Promise<ScenarioDesign[]> {
  return (await readSnapshot()).list;
}

/** 查询指定 mock 场景；删除后的记录不会回落到旧生产数据。 */
export async function getScenarioDesignDetailApi(
  id: number,
): Promise<ScenarioDesign> {
  const item = (await getScenarioDesignListApi()).find(
    (scenario) => scenario.id === id,
  );
  if (!item) throw new Error("Scenario not found");
  return item;
}

/** 新建 mock 场景，仅保存名称与描述，新记录的所有关联数量为 0。 */
export async function createScenarioDesignApi(
  input: ScenarioDesignInput,
): Promise<ScenarioDesign> {
  const name = input.name.trim();
  // 接口层同时拦截空名称，避免绕过表单写入无名称记录。
  if (!name) throw new Error("Scenario name is required");
  const snapshot = await readSnapshot();
  const created: ScenarioDesign = {
    id: snapshot.nextId,
    name,
    description: input.description.trim(),
    dataAssetCount: 0,
    projectCount: 0,
    generationTaskCount: 0,
    generationModelCount: 0,
  };
  await writeMockStorage(STORAGE_KEY, {
    list: [created, ...snapshot.list],
    nextId: snapshot.nextId + 1,
  });
  return created;
}

/** 更新基础信息，保持场景 ID 与关联资源计数。 */
export async function updateScenarioDesignApi(
  id: number,
  input: ScenarioDesignInput,
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Scenario name is required");
  const snapshot = await readSnapshot();
  if (!snapshot.list.some((item) => item.id === id))
    throw new Error("Scenario not found");
  await writeMockStorage(STORAGE_KEY, {
    ...snapshot,
    list: snapshot.list.map((item) =>
      item.id === id
        ? { ...item, name, description: input.description.trim() }
        : item,
    ),
  });
}

/** 删除确认后的 mock 场景并保存新列表，不修改真实场景或其关联资源。 */
export async function deleteScenarioDesignApi(id: number): Promise<void> {
  const snapshot = await readSnapshot();
  await writeMockStorage(STORAGE_KEY, {
    ...snapshot,
    list: snapshot.list.filter((item) => item.id !== id),
  });
}
