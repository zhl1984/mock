import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
const http = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/api/http", () => ({ default: http }));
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
beforeEach(() => {
  vi.clearAllMocks();
  http.get.mockResolvedValue({
    data: {
      code: "0",
      message: "",
      data: {
        list: [
          {
            id: 7,
            ruleName: "旧规则",
            ruleType: "THEN",
            labelId: 2,
            labelName: "汽车",
            ruleDescription: "",
            conditionSummary: "",
          },
        ],
        total: 1,
        pageNo: 1,
        pageSize: 10000,
      },
    },
  });
});

describe("通用规则与真实规则兼容", () => {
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
    expect((await getRuleListApi()).data.list).toHaveLength(3);
  });
  it("复制失败不插入记录，旧规则复制保留旧新建接口契约", async () => {
    const original = (await createRuleApi(input())).data;
    failMockFileWrites();
    await expect(copyRuleApi(original.id)).rejects.toThrow();
    expect((await getRuleListApi()).data.list).toHaveLength(2);
    const legacy = {
      id: 7,
      ...input(),
      genericProperties: undefined,
      labelId: 2,
      labelName: "汽车",
      conditionSummary: "",
    };
    http.get.mockResolvedValueOnce({
      data: { code: "0", message: "", data: legacy },
    });
    http.post.mockResolvedValueOnce({
      data: {
        code: "0",
        message: "",
        data: { ...legacy, id: 8, ruleName: `${legacy.ruleName}-副本` },
      },
    });
    await copyRuleApi(7);
    expect(http.post).toHaveBeenCalledWith(
      "/trusted-rules",
      expect.objectContaining({
        labelId: 2,
        ruleName: `${legacy.ruleName}-副本`,
        ruleContent: legacy.ruleContent,
      }),
    );
  });
  it("并发新增不覆盖其他规则且不复用删除ID", async () => {
    const records = await Promise.all([
      createRuleApi(input()),
      createRuleApi({ ...input(), ruleName: "规则二" }),
    ]);
    expect(new Set(records.map((record) => record.data.id)).size).toBe(2);
    expect((await getRuleListApi()).data.list).toHaveLength(3);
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
    expect(
      (await getRuleListApi()).data.list.map((row) => row.ruleName),
    ).toEqual(["速度约束", "旧规则"]);
    expect(
      (await getRuleListApi({ pageNo: 2, pageSize: 1 })).data.list[0]?.id,
    ).toBe(7);
    expect(http.post).not.toHaveBeenCalled();
    expect(await readTestMockRecord("generic-rule-design-v1")).toMatchObject({
      rules: [created],
    });
  });
  it("旧ID通用化覆盖、改名和删除不会重新出现旧记录", async () => {
    await updateRuleApi(7, input());
    expect((await getRuleListApi()).data.list).toHaveLength(1);
    expect((await getRuleDetailApi(7)).data.ruleName).toBe("速度约束");
    await deleteRuleApi(7);
    expect((await getRuleListApi()).data.list).toHaveLength(0);
    await expect(getRuleDetailApi(7)).rejects.toThrow();
    expect(http.put).not.toHaveBeenCalled();
    expect(http.delete).not.toHaveBeenCalled();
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
  it("后端列表失败不能被本地Mock掩盖", async () => {
    await createRuleApi(input());
    http.get.mockRejectedValueOnce(new Error("真实接口失败"));
    await expect(getRuleListApi()).rejects.toThrow("真实接口失败");
  });
});
