import { createLocalSnapshot } from "@/mock/shared/local-snapshot";
import type {
  QualityPlan,
  QualityPlanInput,
  QualityPlanLevel,
  QualityPlanListParams,
} from "@/api/quality-plan";
import utils from "@/utils";
import { matches, pageOf } from "./collection";

/** 保留质检方案表单读取的业务错误码及可展示文案。 */
export class QualityPlanApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "QualityPlanApiError";
  }
}

const names = [
  "默认两级质检",
  "道路目标全量复核",
  "医学影像双人复核",
  "园区样本抽检",
  "工业缺陷复查",
  "遥感地块检查",
];
const plans: QualityPlan[] = Array.from({ length: 24 }, (_, index) => ({
  id: index + 1,
  name: `${names[index % names.length]} ${Math.floor(index / names.length) + 1}`,
  description: index % 5 ? "按层级检查标注数据并提交质检结果" : "",
  levels: Array.from({ length: (index % 3) + 1 }, (_, level) => {
    const id = index * 10 + level + 1;
    return {
      id,
      draftKey: `quality-plan-level-${id}`,
      name: ["初检", "复检", "终检"][level]!,
      levelOrder: level + 1,
      scope: level ? "sample" : "full",
      sampleRate: level ? 20 : 100,
      executionMode: "single",
      assignmentMode: "automatic",
    };
  }),
}));
const initialCatalog = {
  plans,
  nextPlanId: plans.length + 1,
  nextLevelId: 300,
};
type PlanCatalog = typeof initialCatalog;
const catalog = createLocalSnapshot(
  "quality-plans-v1",
  initialCatalog,
  (value): value is PlanCatalog => {
    const state = value as Partial<PlanCatalog> | null;
    return (
      Array.isArray(state?.plans) &&
      state.plans.every(
        (row) => Number.isSafeInteger(row?.id) && Array.isArray(row.levels),
      ) &&
      Number.isSafeInteger(state.nextPlanId) &&
      Number.isSafeInteger(state.nextLevelId)
    );
  },
);

/** 查询当前方案，缺失时返回原表单可处理的错误。 */
function requirePlan(plans: QualityPlan[], id: number) {
  const row = plans.find((item) => item.id === id);
  if (!row) throw new QualityPlanApiError("160020", "质量方案不存在");
  return row;
}

/** 根据关键词查询方案，再按页截取。 */
export async function listPlans(params: QualityPlanListParams) {
  const { plans } = await catalog.read();
  const matched = plans.filter((row) =>
    matches(params.keyword, row.name, row.description),
  );
  const { list, total, pageNo, pageSize } = pageOf(
    matched,
    params.page,
    params.pageSize,
  );
  return {
    list: list.map(({ id, name, description, levels }) => ({
      id,
      name,
      description,
      levelCount: levels.length,
    })),
    total,
    page: pageNo,
    pageSize,
  };
}

/** 返回独立副本，尚未保存的层级编辑不会影响列表。 */
export async function getPlan(id: number) {
  return requirePlan((await catalog.read()).plans, id);
}

/** 验证名称、层级顺序及抽样比例，保留已有层级的编号。 */
function normalizeLevels(
  state: PlanCatalog,
  levels: QualityPlanLevel[],
  previous?: QualityPlan,
) {
  const seenNames = new Set<string>();
  const usedIds = new Set<number>();
  if (!levels.length)
    throw new QualityPlanApiError("100001", "质量方案至少需要一个质检层级");
  const normalized = levels.map((level, index) => {
    const name = level.name.trim();
    if (!name || name.length > 50)
      throw new QualityPlanApiError(
        "100001",
        "质检层级名称长度需为 1～50 个字符",
      );
    if (seenNames.has(name))
      throw new QualityPlanApiError(
        "160024",
        "同一质量方案内的层级名称不能重复",
      );
    seenNames.add(name);
    if (
      level.id !== undefined &&
      (!previous?.levels.some((item) => item.id === level.id) ||
        usedIds.has(level.id))
    )
      throw new QualityPlanApiError("160024", "质检层级 ID 不合法");
    if (level.id !== undefined) usedIds.add(level.id);
    const sampleRate = level.scope === "full" ? 100 : level.sampleRate;
    if (
      sampleRate === undefined ||
      !Number.isInteger(sampleRate) ||
      sampleRate < 1 ||
      sampleRate > 100
    )
      throw new QualityPlanApiError("160025", "抽样比例需为 1～100 的整数");
    return { ...level, name, sampleRate, levelOrder: index + 1 };
  });
  return normalized.map((level) => {
    const id = level.id ?? state.nextLevelId++;
    return { ...level, id, draftKey: `quality-plan-level-${id}` };
  });
}

/** 新建或修改方案，成功后立即反映到列表和关联选择。 */
export function savePlan(input: QualityPlanInput, id?: number) {
  return catalog.update((state) => {
    const { plans } = state;
    const previous = id === undefined ? undefined : requirePlan(plans, id);
    const name = input.name.trim();
    const description = input.description.trim();
    if (!name || name.length > 50 || description.length > 200)
      throw new QualityPlanApiError("100001", "请检查质量方案名称和描述长度");
    if (plans.some((plan) => plan.name === name && plan.id !== id))
      throw new QualityPlanApiError("160021", "质量方案名称已存在");
    const levels = normalizeLevels(state, input.levels, previous);
    const row = { id: id ?? state.nextPlanId++, name, description, levels };
    if (previous) plans.splice(plans.indexOf(previous), 1, row);
    else plans.unshift(row);
    return utils.cloneDeep(row);
  });
}

/** 删除方案，默认场景模板引用的方案需要保留。 */
export function deletePlan(id: number) {
  return catalog.update(({ plans }) => {
    const row = requirePlan(plans, id);
    if (id === 1)
      throw new QualityPlanApiError("160023", "该质量方案已被场景引用");
    plans.splice(plans.indexOf(row), 1);
  });
}
