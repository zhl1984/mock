import {
  readMockStorage,
  writeMockStorage,
  compareAndSwapMockStorage,
} from "./mock-storage";
import { validGenericRuleInput } from "./generic-rule-validation";
import { i18n } from "@/locales";
import type { Rule, RuleInput } from "./rule";

interface GenericRuleState {
  sequence: number;
  rules: Rule[];
  deletedIds: number[];
}
const KEY = "generic-rule-design-v1";
let pending: Promise<unknown> = Promise.resolve();

/** 同页连续操作有序读取最新快照；失败不阻断下次重试。 */
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const current = pending.catch(() => undefined).then(operation);
  pending = current;
  return current;
}

/**
 * 通用规则覆盖文件必须同时满足规则内容、ID唯一和删除状态约束。
 * 负数ID不能超过已分配序号，否则后续创建可能重复占用已有记录。
 * 损坏文件直接反馈，不退回空集合、不覆盖用户记录。
 */
function isState(value: unknown): value is GenericRuleState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<GenericRuleState>;
  return (
    Number.isSafeInteger(state.sequence) &&
    Number(state.sequence) >= 0 &&
    Array.isArray(state.rules) &&
    state.rules.every(
      (rule) =>
        validGenericRuleInput(rule) &&
        Number.isSafeInteger(rule.id) &&
        rule.id !== 0,
    ) &&
    new Set(state.rules.map((rule) => rule.id)).size === state.rules.length &&
    Array.isArray(state.deletedIds) &&
    state.deletedIds.every((id) => Number.isSafeInteger(id) && id !== 0) &&
    !state.rules.some((rule) => state.deletedIds!.includes(rule.id)) &&
    [...state.rules.map((rule) => rule.id), ...state.deletedIds].every(
      (id) => id > 0 || -id <= Number(state.sequence),
    )
  );
}

/** 读取通用规则覆盖，未创建过文件时仅使用空集合，不生成假规则。 */
export async function readGenericRuleState(): Promise<GenericRuleState> {
  return (
    (await readMockStorage(KEY, isState)) ?? {
      sequence: 0,
      rules: [],
      deletedIds: [],
    }
  );
}

/** 新规则负数ID与服务端正数ID隔离；对旧ID编辑只写本地覆盖。 */
export function saveGenericRule(input: RuleInput, id?: number): Promise<Rule> {
  return serialize(() => saveRule(input, id));
}

/**
 * 在串行事务中重新读取最新文件，分配ID或覆盖指定旧ID。
 * 数据写入成功后才返回快照；写入失败不会修改列表或发出成功通知。
 * 正数覆盖不改写真实后端记录，后续接入新接口时仅替换此适配。
 */
async function saveRule(input: RuleInput, id?: number): Promise<Rule> {
  if (!validGenericRuleInput(input))
    throw new Error(i18n.global.t("genericRules.invalid"));
  const stored = await readMockStorage(KEY, isState);
  const state = stored ?? { sequence: 0, rules: [], deletedIds: [] };
  if (
    id !== undefined &&
    (!Number.isSafeInteger(id) ||
      id === 0 ||
      state.deletedIds.includes(id) ||
      (id < 0 && !state.rules.some((rule) => rule.id === id)))
  )
    throw new Error(i18n.global.t("genericRules.notFound"));
  const sequence = id === undefined ? state.sequence + 1 : state.sequence;
  const rule: Rule = {
    id: id ?? -sequence,
    ruleName: input.ruleName.trim(),
    ruleType: input.ruleType,
    ruleDescription: input.ruleDescription?.trim() || null,
    // Vue表单可能包含响应式嵌套对象；JSON业务结构序列化为独立快照后再落盘。
    genericProperties: JSON.parse(JSON.stringify(input.genericProperties)),
    ruleContent: JSON.parse(JSON.stringify(input.ruleContent)),
    conditionSummary: "",
  };
  const next = {
    sequence,
    rules: [rule, ...state.rules.filter((item) => item.id !== rule.id)],
    deletedIds: state.deletedIds,
  };
  if (stored) {
    // 比较并写避免不同标签页覆盖刚保存的规则；冲突保留草稿并提示重试。
    if (!(await compareAndSwapMockStorage(KEY, stored, next)))
      throw new Error(i18n.global.t("genericRules.conflict"));
  } else await writeMockStorage(KEY, next);
  return rule;
}

/** 删除覆盖时记录墓碑，真实旧记录不能在下一次合并后重新出现。 */
export function deleteGenericRule(id: number): Promise<boolean> {
  return serialize(() => deleteRule(id));
}

/**
 * 删除与新增共用事务，不能用较旧的集合覆盖其他刚保存的规则。
 * 删除本地覆盖同时留下墓碑，使同ID服务端旧记录不会再次出现。
 * 非本地记录返回false，调用方继续原真实删除接口。
 */
async function deleteRule(id: number): Promise<boolean> {
  const state = await readGenericRuleState();
  if (!state.rules.some((rule) => rule.id === id)) return false;
  const next = {
    ...state,
    rules: state.rules.filter((rule) => rule.id !== id),
    deletedIds: [...new Set([...state.deletedIds, id])],
  };
  if (!(await compareAndSwapMockStorage(KEY, state, next)))
    throw new Error(i18n.global.t("genericRules.conflict"));
  return true;
}
