import { describe, expect, it } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import {
  createRuleApi,
  updateRuleApi,
  deleteRuleApi,
  getRuleListApi,
  getRuleDetailApi,
  copyRuleApi,
  type RuleInput,
} from "./rule";
import type { LabelAttribute } from "./label";
const property: LabelAttribute = {
  id: 1,
  attributeName: "速度",
  sortOrder: 1,
  toolBindings: [],
  config: {
    valueType: "NUMBER",
    defaultValue: null,
    required: false,
    readOnly: false,
    constraint: {},
  },
};
const input = (): RuleInput => ({
  ruleName: "速度约束",
  ruleType: "THEN",
  ruleDescription: "通用规则",
  genericProperties: [structuredClone(property)],
  ruleContent: {
    then: {
      logic: "AND",
      conditions: [{ labelAttributeId: 1, operator: "GREATER_THAN", value: 0 }],
    },
  },
});
describe("通用规则与本地标签规则", () => {
  it("复制完整通用规则到独立记录，名称追加-副本且后续编辑不影响原规则", async () => {
    const original = (await createRuleApi(input())).data;
    const copied = (await copyRuleApi(original.id)).data;
    expect(copied).toMatchObject({
      ...original,
      id: copied.id,
      ruleName: `${original.ruleName}-副本`,
    });
    expect(copied.id).not.toBe(original.id);
    copied.genericProperties![0]!.attributeName = "副本属性";
    await updateRuleApi(copied.id, { ...copied });
    expect(
      (await getRuleDetailApi(original.id)).data.genericProperties?.[0]
        ?.attributeName,
    ).toBe("速度");
    expect((await getRuleListApi()).data.list).toHaveLength(26);
  });
  it("复制失败保留原列表，标签规则可复制为独立记录", async () => {
    const legacy = (await getRuleDetailApi(100)).data;
    const copy = (await copyRuleApi(legacy.id)).data;
    expect(copy).toMatchObject({
      labelId: legacy.labelId,
      ruleName: legacy.ruleName + "-副本",
      ruleContent: legacy.ruleContent,
    });
    expect(copy.id).not.toBe(legacy.id);
    await deleteRuleApi(copy.id);
    const original = (await createRuleApi(input())).data;
    failMockFileWrites();
    await expect(copyRuleApi(original.id)).rejects.toThrow();
    expect((await getRuleListApi({ keyword: "速度约束" })).data.total).toBe(1);
  });
  it("并发新增不覆盖其他规则且不复用删除ID", async () => {
    const records = await Promise.all([
      createRuleApi(input()),
      createRuleApi({ ...input(), ruleName: "规则二" }),
    ]);
    expect(new Set(records.map((record) => record.data.id)).size).toBe(2);
    expect((await getRuleListApi()).data.list).toEqual(
      expect.arrayContaining(records.map((record) => record.data)),
    );
    await deleteRuleApi(records[0]!.data.id);
    expect((await createRuleApi(input())).data.id).not.toBe(
      records[0]!.data.id,
    );
  });
  it("无标签ID创建、重读、合并和分页；不向旧保存接口发送新协议", async () => {
    const created = (await createRuleApi(input())).data;
    expect(created.id).toBeLessThan(0);
    expect(created).not.toHaveProperty("labelId");
    expect((await getRuleDetailApi(created.id)).data).toEqual(created);
    expect((await getRuleListApi({ keyword: "速度约束" })).data.list).toEqual([
      created,
    ]);
    expect(
      (await getRuleListApi({ pageNo: 2, pageSize: 1 })).data.list[0]?.id,
    ).toBe(100);
    expect(await readTestMockRecord("generic-rule-design-v1")).toMatchObject({
      rules: [created],
    });
  });
  it("旧ID通用化覆盖、改名和删除不会重新出现旧记录", async () => {
    await updateRuleApi(101, input());
    expect((await getRuleListApi()).data.list).toHaveLength(24);
    expect((await getRuleDetailApi(101)).data.ruleName).toBe("速度约束");
    await deleteRuleApi(101);
    expect((await getRuleListApi()).data.list).toHaveLength(23);
    await expect(getRuleDetailApi(101)).rejects.toThrow();
  });
  it("损坏文件、非法属性、失效条件和写入失败均不伪造保存成功", async () => {
    const invalid = input();
    invalid.genericProperties![0]!.attributeName = "";
    await expect(createRuleApi(invalid)).rejects.toThrow();
    const broken = input();
    broken.ruleContent.then.conditions[0]!.labelAttributeId = 999;
    await expect(createRuleApi(broken)).rejects.toThrow();
    failMockFileWrites();
    await expect(createRuleApi(input())).rejects.toThrow();
  });
  it("已存在但损坏的规则快照不能被默认数据覆盖", async () => {
    await writeTestMockRecord("generic-rule-design-v1", {});
    await expect(getRuleListApi()).rejects.toThrow();
    expect(await readTestMockRecord("generic-rule-design-v1")).toEqual({});
  });
});
