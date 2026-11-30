import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import {
  readBundledMockRecord,
  writeBundledMockRecord,
} from "@/api/bundled-mock-storage";
import {
  createProjectDesign,
  getCreatedProjectDesignDetail,
} from "@/api/project-design";
import { embodiedProjectDesignSeed } from "@/api/project-design-seed";
import {
  createDefaultLlmConfig,
  getLlmImageSystemConfig,
  previewLlmResult,
} from "./index";

const KEY = "llm-image-system-config-v1";
useMockFileStorage();
afterEach(() => vi.unstubAllEnvs());

/** 测试协议独立声明，不从实现默认值反推正确配置。 */
function systemConfig() {
  return {
    version: 7,
    modelId: "admin-vision-v2",
    modelName: "管理员指定视觉服务",
    designOnly: false,
    mapping: {
      objectsPath: "result.targets",
      labelPath: "category",
      geometryPath: "bounds",
      attributesPath: "attributes",
      tagsPath: "scene",
      captionPath: "description",
      geometry: "rectangle",
      coordinateFormat: "xyxy",
      coordinateSpace: "pixels",
    },
  };
}

describe("管理员大模型系统配置", () => {
  it("缺少配置时明确失败，不选择候选模型第一项", async () => {
    await writeTestMockRecord("llm-image-model-options-v2", [
      { id: "first-model", name: "候选服务", designOnly: true },
    ]);
    await expect(getLlmImageSystemConfig()).rejects.toThrow(/未配置/);
  });

  it.each([
    { ...systemConfig(), version: 0 },
    { ...systemConfig(), version: 1.5 },
    { ...systemConfig(), modelId: " " },
    { ...systemConfig(), modelName: "" },
    { ...systemConfig(), designOnly: "true" },
    { ...systemConfig(), mapping: null },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, tagsPath: null },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, geometry: "circle" },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, coordinateFormat: "auto" },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, coordinateSpace: "auto" },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, geometryPath: "" },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, labelPath: "" },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, objectsPath: "__proto__.objects" },
    },
    {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, captionPath: "caption()" },
    },
  ])("错误系统配置不会静默回退为设计默认值：%j", async (value) => {
    await writeTestMockRecord(KEY, value);
    await expect(getLlmImageSystemConfig()).rejects.toThrow(
      /Invalid mock data|无效/,
    );
  });

  it.each([
    ["geometry", ["rectangle"]],
    ["coordinateFormat", ["xyxy"]],
    ["coordinateSpace", ["pixels"]],
  ])("拒绝可转换成枚举字符串的错误字段类型：%s", async (key, value) => {
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, [String(key)]: value },
    });
    await expect(getLlmImageSystemConfig()).rejects.toThrow(
      /Invalid mock data|无效/,
    );
  });

  it.each([
    "result.constructor.targets",
    "result.prototype.targets",
    "result.__proto__.targets",
    "result[0].__proto__.targets",
    "result..targets",
    "result[foo]",
    "result[0",
    "result.targets()",
  ])("拒绝危险或不受支持的路径：%s", async (path) => {
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      mapping: { ...systemConfig().mapping, objectsPath: path },
    });
    await expect(getLlmImageSystemConfig()).rejects.toThrow(
      /Invalid mock data|无效/,
    );
  });

  it("嵌套数组路径通过校验后能按相同语法解析实际结果", async () => {
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      mapping: {
        ...systemConfig().mapping,
        objectsPath: "$.result[0].targets",
      },
    });
    const config = await getLlmImageSystemConfig();
    expect(
      previewLlmResult(
        {
          result: [
            {
              targets: [
                {
                  category: "car",
                  bounds: [2, 3, 8, 9],
                  attributes: { color: "白色" },
                },
              ],
            },
          ],
          scene: { weather: "晴天" },
          description: "道路",
        },
        config.mapping,
        100,
        100,
      ),
    ).toMatchObject({
      objects: [
        { label: "car", bbox: [2, 3, 8, 9], attributes: { color: "白色" } },
      ],
      tags: { weather: "晴天" },
      caption: "道路",
    });
  });

  it("管理员升级服务协议后已创建项目保留原系统版本和映射快照", async () => {
    await writeTestMockRecord(KEY, systemConfig());
    const config = await getLlmImageSystemConfig();
    const created = await createProjectDesign({
      ...embodiedProjectDesignSeed,
      projectType: "llm-image-annotation",
      llmImage: {
        ...createDefaultLlmConfig(),
        systemConfigVersion: config.version,
        modelId: config.modelId,
        modelName: config.modelName,
        mapping: config.mapping,
      },
    });
    config.mapping.objectsPath = "caller.changed";
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      version: 8,
      modelId: "admin-vision-v3",
      mapping: { ...systemConfig().mapping, objectsPath: "new.targets" },
    });
    expect(await getLlmImageSystemConfig()).toMatchObject({
      version: 8,
      modelId: "admin-vision-v3",
      mapping: { objectsPath: "new.targets" },
    });
    expect(
      (await getCreatedProjectDesignDetail(created.projectCode))?.llmImage,
    ).toMatchObject({
      systemConfigVersion: 7,
      modelId: "admin-vision-v2",
      mapping: { objectsPath: "result.targets" },
    });
  });

  it("预览接口可缺省且不阻断普通项目系统配置读取", async () => {
    await writeTestMockRecord(KEY, systemConfig());
    expect(await getLlmImageSystemConfig()).toEqual(systemConfig());
  });

  it("接受管理员配置的平台后台相对路径", async () => {
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      promptStructureEndpoint: "/platform/v1.0/prompt-structure",
    });
    expect(await getLlmImageSystemConfig()).toMatchObject({
      promptStructureEndpoint: "/platform/v1.0/prompt-structure",
    });
  });

  it.each([
    "",
    "/",
    "//other.test/api",
    "https://other.test/api",
    "api/preview",
    "/api?x=1",
    "/api#hash",
    "/api\\preview",
    "/api /preview",
    "/api\n",
    "/api\r",
    "/api\t",
    "/api/../preview",
    "/api/%2e%2e/preview",
    "/api/http:preview",
    null,
    3,
  ])("拒绝无效或越界预览接口配置：%j", async (endpoint) => {
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      promptStructureEndpoint: endpoint,
    });
    await expect(getLlmImageSystemConfig()).rejects.toThrow(
      /Invalid mock data|无效/,
    );
  });

  it("按指定管理员协议返回配置，读取结果与存储及后续版本相互独立", async () => {
    await writeTestMockRecord(KEY, systemConfig());
    const first = await getLlmImageSystemConfig();
    expect(first).toEqual(systemConfig());
    first.mapping.objectsPath = "changed";
    expect((await getLlmImageSystemConfig()).mapping.objectsPath).toBe(
      "result.targets",
    );
    const frozen = await getLlmImageSystemConfig();
    await writeTestMockRecord(KEY, {
      ...systemConfig(),
      version: 8,
      modelId: "admin-vision-v3",
    });
    expect(await getLlmImageSystemConfig()).toMatchObject({
      version: 8,
      modelId: "admin-vision-v3",
    });
    expect(frozen).toEqual(systemConfig());
  });

  it("静态构建读取明确内置设计样例，采用标准结果协议", async () => {
    vi.stubEnv("DEV", false);
    const config = await getLlmImageSystemConfig();
    expect(config).toEqual({
      version: 1,
      modelId: "design-vision",
      modelName: "多模态视觉服务（设计样例）",
      designOnly: true,
      mapping: {
        objectsPath: "objects",
        labelPath: "label",
        geometryPath: "bbox",
        attributesPath: "score",
        tagsPath: "tags",
        captionPath: "caption",
        geometry: "rectangle",
        coordinateFormat: "xyxy",
        coordinateSpace: "pixels",
      },
    });
    expect(
      previewLlmResult(
        {
          objects: [{ label: "car", bbox: [1, 2, 3, 4], score: null }],
          tags: { weather: "晴天" },
          caption: "道路",
        },
        config.mapping,
        100,
        100,
      ),
    ).toMatchObject({
      objects: [{ label: "car", bbox: [1, 2, 3, 4] }],
      tags: { weather: "晴天" },
      caption: "道路",
    });
  });

  it("静态模式已损坏的配置同样拒绝，不恢复内置样例", async () => {
    vi.stubEnv("DEV", false);
    const original = readBundledMockRecord(KEY);
    writeBundledMockRecord(KEY, { version: 1 });
    try {
      await expect(getLlmImageSystemConfig()).rejects.toThrow(
        /Invalid mock data|无效/,
      );
    } finally {
      writeBundledMockRecord(KEY, original);
    }
  });
});
