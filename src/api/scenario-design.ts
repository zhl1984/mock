import { compareAndSwapMockStorage, readMockStorage } from "./mock-storage";
import type { Scenario } from "./scenario";

type ScenarioConfiguration = Omit<
  Scenario,
  "sceneId" | "sceneName" | "sceneDesc" | "labelModelMappings" | "ruleMappings"
> & {
  labelModelMappings: Omit<Scenario["labelModelMappings"][number], "sceneId">[];
  ruleMappings: Omit<
    NonNullable<Scenario["ruleMappings"]>[number],
    "sceneId"
  >[];
};
type SavedScenarioConfiguration = ScenarioConfiguration & {
  labelModelMappings: Scenario["labelModelMappings"];
  ruleMappings: NonNullable<Scenario["ruleMappings"]>;
};

/** 简化场景表单；独立于生产场景的标注配置契约。 */
export interface ScenarioDesignInput {
  name: string;
  description: string;
  configuration?: ScenarioConfiguration;
}

/** 场景列表的基础信息及四项关联数量，后续由新场景接口提供。 */
export interface ScenarioDesign
  extends Omit<ScenarioDesignInput, "configuration"> {
  configuration?: SavedScenarioConfiguration;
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
    (item.configuration === undefined || isConfiguration(item.configuration)) &&
    counts.every(
      (count) =>
        typeof count === "number" && Number.isInteger(count) && count >= 0,
    )
  );
}

/** 关联项和基础信息一起保存，旧场景允许缺省配置。 */
function isConfiguration(value: unknown): value is SavedScenarioConfiguration {
  const config = value as Partial<ScenarioConfiguration> | null;
  return (
    !!config &&
    typeof config.annotationTypeId === "number" &&
    typeof config.annotationTypeName === "string" &&
    typeof config.qualityPlanId === "number" &&
    typeof config.qualityPlanName === "string" &&
    Array.isArray(config.labelModelMappings) &&
    Array.isArray(config.ruleMappings)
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

/** 将旧列表迁移为带编号的快照，保留已删除场景的编号边界。 */
function normalizeSnapshot(
  stored: ScenarioSnapshot | ScenarioDesign[] | null,
): ScenarioSnapshot {
  if (stored === null)
    return {
      list: structuredClone(initialScenarios),
      nextId: initialScenarios.length + 1,
    };
  if (!Array.isArray(stored)) return stored;
  return {
    list: stored,
    nextId:
      Math.max(initialScenarios.length, ...stored.map((item) => item.id)) + 1,
  };
}

/** 比较原始快照，兼容首次保存及旧数组格式。 */
async function changeScenarios<T>(
  change: (snapshot: ScenarioSnapshot) => T,
): Promise<T> {
  const previous = await readMockStorage(STORAGE_KEY, isSnapshot);
  const next = normalizeSnapshot(structuredClone(previous));
  const result = change(next);
  if (!(await compareAndSwapMockStorage(STORAGE_KEY, previous, next)))
    throw new Error("本地场景已变更，请重试");
  return result;
}

/** 同步关联记录的场景编号，由存储层完成新场景 ID 分配。 */
function bindConfiguration(
  config: ScenarioConfiguration,
  sceneId: number,
): SavedScenarioConfiguration {
  return {
    ...config,
    labelModelMappings: config.labelModelMappings.map((entry) => ({
      ...entry,
      sceneId,
    })),
    ruleMappings: config.ruleMappings.map((entry) => ({ ...entry, sceneId })),
  };
}

/** 查询持久化场景快照，关闭会话或重启项目后继续读取用户操作。 */
export async function getScenarioDesignListApi(): Promise<ScenarioDesign[]> {
  return normalizeSnapshot(await readMockStorage(STORAGE_KEY, isSnapshot)).list;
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
  return changeScenarios((snapshot) => {
    const id = snapshot.nextId++;
    const created: ScenarioDesign = {
      id,
      name,
      description: input.description.trim(),
      dataAssetCount: 0,
      projectCount: 0,
      generationTaskCount: 0,
      generationModelCount: 0,
      ...(input.configuration && {
        configuration: bindConfiguration(input.configuration, id),
      }),
    };
    snapshot.list.unshift(created);
    return created;
  });
}

/** 更新基础信息，保持场景 ID 与关联资源计数。 */
export async function updateScenarioDesignApi(
  id: number,
  input: ScenarioDesignInput,
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Scenario name is required");
  await changeScenarios(({ list }) => {
    const row = list.find((item) => item.id === id);
    if (!row) throw new Error("Scenario not found");
    row.name = name;
    row.description = input.description.trim();
    if (input.configuration)
      row.configuration = bindConfiguration(input.configuration, id);
  });
}

/** 删除确认后的 mock 场景并保存新列表，不修改真实场景或其关联资源。 */
export async function deleteScenarioDesignApi(id: number): Promise<void> {
  await changeScenarios(({ list }) => {
    const index = list.findIndex((item) => item.id === id);
    if (index >= 0) list.splice(index, 1);
  });
}
