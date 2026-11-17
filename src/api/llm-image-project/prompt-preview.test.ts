import { AxiosError, type AxiosAdapter } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import http from "@/api/http";
import { i18n } from "@/locales";
import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { createDefaultLlmConfig } from "./defaults";
import { getLlmPromptStructurePreview } from "./prompt-preview";

vi.mock("@/router", () => ({ toLogin: vi.fn() }));
const { generateWithMultimodal } = vi.hoisted(() => ({
  generateWithMultimodal: vi.fn(),
}));
vi.mock("./prompt-model-service", () => ({
  generatePromptStructureWithMultimodal: generateWithMultimodal,
}));
useMockFileStorage();
const originalAdapter = http.defaults.adapter;
const endpoint = "/platform/prompt-structure";
const tr = (key: string) => i18n.global.t(`llmImageForm.${key}`);
let requests: Array<{
  url?: string;
  data: unknown;
  timeout?: number;
  skipError?: boolean;
}>;

/** 传输层保留真实 Axios 序列化和拦截器，不访问任何后端或第三方服务。 */
function respond(data: unknown, status = 200): void {
  const adapter: AxiosAdapter = async (config) => {
    requests.push({
      url: config.url,
      data: JSON.parse(config.data),
      timeout: config.timeout,
      skipError: config.skipError,
    });
    const response = { status, statusText: "", headers: {}, data, config };
    if (config.validateStatus?.(status)) return response;
    throw new AxiosError(
      "Request failed",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      response,
    );
  };
  http.defaults.adapter = adapter;
}

/** 系统配置仅声明平台相对接口，生产 API 密钥不进入预览请求。 */
function systemConfig(promptStructureEndpoint: string | undefined = endpoint) {
  return {
    version: 7,
    modelId: "admin-service",
    modelName: "系统模型",
    designOnly: false,
    mapping: createDefaultLlmConfig().mapping,
    ...(promptStructureEndpoint === undefined
      ? {}
      : { promptStructureEndpoint }),
  };
}

/** 通用人体枚举结构不依赖道路字段或预设输出类别。 */
function preview() {
  return {
    source: "model",
    systemConfigVersion: 7,
    outputType: "object",
    sections: [
      {
        title: "人体外观",
        path: "$",
        description: "按图像证据标注",
        fields: [
          {
            name: "人物",
            path: "$.人物",
            type: "array",
            required: true,
            children: [
              {
                name: "性别",
                type: "string",
                enumValues: ["男", "女", "不确定"],
                example: "不确定",
              },
              {
                name: "年龄段",
                type: "string | null",
                required: false,
                enumValues: ["儿童", "青年", "中年", "老年", null],
                example: null,
              },
              { name: "遮挡比例", type: "number", example: 0.5 },
              {
                name: "戴眼镜",
                type: "boolean",
                enumValues: [true, false],
                example: false,
              },
            ],
          },
        ],
      },
    ],
    rules: ["仅按可见证据判断", "保留枚举约束"],
    issues: [
      {
        severity: "warning",
        message: "年龄无法确定时填写不确定",
        path: "$.人物.年龄段",
      },
      { severity: "error", message: "提示词未明确多人处理顺序" },
    ],
  };
}

beforeEach(async () => {
  requests = [];
  generateWithMultimodal.mockReset();
  await writeTestMockRecord("llm-image-system-config-v1", systemConfig());
  respond({ code: "0", data: preview() });
});
afterEach(() => {
  http.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe("后端模型生成提示词结构", () => {
  it("完整人体枚举提示词原文透传，不拼接协议、不提取JSON，保留通用结构及null和语义问题", async () => {
    const prompt = `  你是人体图像标注专家。\n只根据可见人体证据标注：\n性别枚举：男、女、不确定。\n年龄段枚举：儿童、青年、中年、老年、不确定。\n上衣颜色枚举：黑、白、红、黄、蓝、绿、其他、不确定。\n头部朝向枚举：正面、背面、左侧、右侧、不确定。\n姿态枚举：站立、行走、坐姿、蹲姿、其他、不确定。\n遮挡比例为0到1；无法判定的属性使用null。\n多个人逐个记录，禁止补充被遮挡的事实。  \n`;
    const result = await getLlmPromptStructurePreview(prompt);
    expect(requests).toEqual([
      { url: endpoint, data: { prompt }, timeout: 120000, skipError: true },
    ]);
    expect(result).toEqual(preview());
    expect(result.sections[0]!.fields[0]!.children![1]!.example).toBeNull();
    expect(result.issues).toHaveLength(2);
  });

  it("未配置独立结构接口时复用已有多模态模型，不发独立服务请求", async () => {
    const config = systemConfig();
    delete (config as { promptStructureEndpoint?: string })
      .promptStructureEndpoint;
    await writeTestMockRecord("llm-image-system-config-v1", config);
    generateWithMultimodal.mockResolvedValue(preview());
    const result = await getLlmPromptStructurePreview("用户自定义提示词");
    expect(generateWithMultimodal).toHaveBeenCalledWith("用户自定义提示词", 7);
    expect(result).toEqual(preview());
    expect(requests).toEqual([]);
  });

  it("复用服务失败时如实失败，不回退正则或默认结构", async () => {
    const config = systemConfig();
    delete (config as { promptStructureEndpoint?: string })
      .promptStructureEndpoint;
    await writeTestMockRecord("llm-image-system-config-v1", config);
    generateWithMultimodal.mockRejectedValue(new Error("多模态服务未启用"));
    await expect(getLlmPromptStructurePreview("输出任意字段")).rejects.toThrow(
      "多模态服务未启用",
    );
    expect(requests).toEqual([]);
  });

  it("空白提示词不发请求，trim只用于判空", async () => {
    await expect(getLlmPromptStructurePreview(" \n\t ")).rejects.toThrow(
      tr("previewFailed"),
    );
    expect(requests).toEqual([]);
  });

  it.each([200, 400])(
    "HTTP%s业务失败优先显示业务message，不返回数据",
    async (status) => {
      respond(
        {
          message: "外层错误",
          data: { code: "E_QUOTA", message: "模型配额不足", data: preview() },
        },
        status,
      );
      await expect(getLlmPromptStructurePreview("任意提示词")).rejects.toThrow(
        "模型配额不足",
      );
      expect(requests).toHaveLength(1);
    },
  );

  it("外层明确失败时不能因内层成功码而误报成功", async () => {
    respond({
      code: "E_GATEWAY",
      message: "网关拒绝请求",
      data: { code: "0", data: preview() },
    });
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      "网关拒绝请求",
    );
  });

  it("系统配置缺失或错误时明确不可用，不发预览请求", async () => {
    await writeTestMockRecord("llm-image-system-config-v1", { version: 0 });
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      tr("previewUnavailable"),
    );
    expect(requests).toEqual([]);
  });

  it("直接业务包装数值0与内嵌业务包装均可读取成功，返回独立副本", async () => {
    const value = preview();
    respond({ code: 0, data: value });
    const result = await getLlmPromptStructurePreview("任何自然语言");
    result.sections[0]!.fields[0]!.name = "调用方修改";
    expect(value.sections[0]!.fields[0]!.name).toBe("人物");
    respond({ message: "外层", data: { code: "0", data: preview() } });
    expect(await getLlmPromptStructurePreview("任何自然语言")).toEqual(
      preview(),
    );
  });

  it("业务错误没有内层message时使用外层message，均缺失时本地化失败", async () => {
    respond({ message: "外层可读错误", data: { code: "E_MODEL" } });
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      "外层可读错误",
    );
    respond({ code: 1 });
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      tr("previewFailed"),
    );
  });

  it.each([
    null,
    {},
    { ...preview(), outputType: "geometry" },
    { ...preview(), source: "prompt-example" },
    { ...preview(), systemConfigVersion: 0 },
    { ...preview(), sections: null },
    { ...preview(), rules: [" "] },
    { ...preview(), issues: [{ severity: "error", message: "" }] },
    { ...preview(), issues: [{ severity: "info", message: "错误级别" }] },
    { ...preview(), sections: [{ title: " ", fields: [] }] },
    {
      ...preview(),
      sections: [{ title: "人物", fields: [{ name: " ", type: "string" }] }],
    },
    {
      ...preview(),
      sections: [{ title: "人物", fields: [{ name: "身高", type: " " }] }],
    },
    {
      ...preview(),
      sections: [
        {
          title: "人物",
          fields: [{ name: "年龄", type: "number", required: "true" }],
        },
      ],
    },
    {
      ...preview(),
      sections: [
        {
          title: "人物",
          fields: [
            { name: "年龄", type: "number", enumValues: [{ value: 1 }] },
          ],
        },
      ],
    },
    {
      ...preview(),
      sections: [
        {
          title: "人物",
          fields: [{ name: "年龄", type: "number", enumValues: [[1]] }],
        },
      ],
    },
    {
      ...preview(),
      sections: [
        {
          title: "人物",
          fields: [{ name: "年龄", type: "number", example: Infinity }],
        },
      ],
    },
    { ...preview(), sections: [{ title: "人物", path: 3, fields: [] }] },
    {
      ...preview(),
      sections: [
        {
          title: "人物",
          fields: [{ name: "年龄", type: "number", children: {} }],
        },
      ],
    },
    {
      ...preview(),
      sections: [
        {
          title: "人物",
          fields: [{ name: "年龄", type: "number", description: null }],
        },
      ],
    },
  ])("成功业务码但响应无效时不回退示例：%j", async (value) => {
    respond({ code: "0", data: value });
    await expect(
      getLlmPromptStructurePreview('请生成结构，不要采用{"objects":[]}'),
    ).rejects.toThrow(tr("previewInvalidResponse"));
    expect(requests).toHaveLength(1);
  });

  it.each([{}, { data: preview() }, { code: false, data: preview() }])(
    "缺失或不合法业务码不能当作成功：%j",
    async (value) => {
      respond(value);
      await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow();
    },
  );

  it("深层结构及深层示例有明确上限，不能导致递归渲染崩溃", async () => {
    let field: Record<string, unknown> = { name: "叶子", type: "string" };
    for (let i = 0; i < 30; i++)
      field = { name: "子字段", type: "object", children: [field] };
    respond({
      code: "0",
      data: { ...preview(), sections: [{ title: "递归", fields: [field] }] },
    });
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      tr("previewInvalidResponse"),
    );
    let example: unknown = "值";
    for (let i = 0; i < 30; i++) example = { child: example };
    respond({
      code: "0",
      data: {
        ...preview(),
        sections: [
          {
            title: "示例",
            fields: [{ name: "数据", type: "object", example }],
          },
        ],
      },
    });
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      tr("previewInvalidResponse"),
    );
  });

  it.each(["object", "array", "text", "unknown"])(
    "接受任意根输出类型：%s",
    async (outputType) => {
      respond({ code: "0", data: { ...preview(), outputType } });
      expect((await getLlmPromptStructurePreview("提示词")).outputType).toBe(
        outputType,
      );
    },
  );

  it("HTTP500的内层message优先，网络无响应时返回本地化错误且不伪造结果", async () => {
    respond(
      { message: "外层服务器错误", data: { message: "模型服务不可用" } },
      500,
    );
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      "模型服务不可用",
    );
    http.defaults.adapter = async (config) => {
      throw new AxiosError("Network Error", "ERR_NETWORK", config);
    };
    await expect(getLlmPromptStructurePreview("提示词")).rejects.toThrow(
      tr("previewFailed"),
    );
  });
});
