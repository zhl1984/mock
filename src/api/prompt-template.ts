/** 前端标注结构模型，不预设后端 JSON 字段协议。 */
export type AnnotationPropertyType =
  | "string"
  | "emnu"
  | "boolean"
  | "date"
  | "number";
export type AnnotationOption =
  | string
  | number
  | { value: string | number; label: string | number };
export interface AnnotationStructureModel {
  labels: Array<{
    id: string;
    name: string;
    properties: Array<{
      id: string;
      name: string;
      type: AnnotationPropertyType;
      desc: string;
      options?: AnnotationOption[];
    }>;
  }>;
}
import { i18n } from "@/locales";
/** UI 设计阶段的原始模版模型；不包含页面展示字段或后端协议字段。 */
export interface PromptTemplateRecord {
  id: string;
  name: string;
  types: string[];
  description: string;
  createdAt: string | null;
  creatorName: string | null;
}

/** 暂定类型编码，语言文案由使用方通过国际化映射。 */
export const PROMPT_TEMPLATE_TYPES = [
  "detection",
  "caption",
  "structured",
  "visual-qa",
  "chain-of-thought",
] as const;

/** 仅用于提示词模版界面验收；无真实接口时不发起网络请求。 */
const mockList: PromptTemplateRecord[] = [
  {
    id: "000013",
    name: "测试模版-内容提取",
    types: ["structured", "detection"],
    description: "",
    createdAt: "2026-12-04T10:29:50+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000012",
    name: "道路2D工作台标准标注提示词",
    types: ["detection", "structured", "caption"],
    description: "对齐现有 2D 图像标注工作台的目标类别",
    createdAt: "2026-12-03T15:12:00+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000011",
    name: "目标属性分类提示词",
    types: ["structured"],
    description: "",
    createdAt: "2026-11-30T22:27:15+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000010",
    name: "2D图文描述提示词",
    types: ["caption"],
    description: "",
    createdAt: "2026-11-30T22:26:38+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000009",
    name: "目标检测提示词",
    types: ["detection"],
    description: "",
    createdAt: "2026-11-30T22:26:11+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000003",
    name: "图片中文描述",
    types: ["caption"],
    description: "生成用于文本重排的图片中文描述。",
    createdAt: "2026-11-27T12:00:00+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000005",
    name: "测测试",
    types: ["detection"],
    description: "",
    createdAt: "2026-11-24T14:59:12+08:00",
    creatorName: "本地设计管理员",
  },
  {
    id: "000006",
    name: "治安防控提示词",
    types: ["detection", "structured"],
    description: "",
    createdAt: null,
    creatorName: null,
  },
  {
    id: "000007",
    name: "自动驾驶提示词",
    types: ["detection", "caption", "structured"],
    description: "",
    createdAt: null,
    creatorName: null,
  },
];

// 补充分页验收数据，涵盖五种类型；所有 ID 与后续新增编号保持唯一。
mockList.push(
  ...Array.from(
    { length: 22 },
    (_, index): PromptTemplateRecord => ({
      id: String(14 + index).padStart(6, "0"),
      name: `分页验证提示词模版 ${index + 1}`,
      types: [PROMPT_TEMPLATE_TYPES[index % PROMPT_TEMPLATE_TYPES.length]!],
      description: `用于搜索、类型筛选和跨页操作验收的第 ${index + 1} 条模拟记录`,
      createdAt: "2026-12-07T10:00:00+08:00",
      creatorName: "本地设计管理员",
    }),
  ),
);
/** 无请求参数，返回完整原始模版集合；复制数组防止界面修改污染设计数据。 */
export async function getPromptTemplateListApi(): Promise<
  PromptTemplateRecord[]
> {
  return records.map(({ content: _content, ...record }) => ({
    ...record,
    types: [...record.types],
  }));
}

/** 二级页编辑数据与列表原始模型分离，正文仅通过详情读取。 */
export interface PromptTemplateDetail extends PromptTemplateRecord {
  content: string;
  annotationStructure?: AnnotationStructureModel;
}
export type PromptTemplatePayload = Pick<
  PromptTemplateDetail,
  "name" | "types" | "content" | "description" | "annotationStructure"
>;

// 页面草稿与运行期 mock 数据隔离；刷新整个应用才恢复初始示例。
const records: PromptTemplateDetail[] = mockList.map((row) => ({
  ...row,
  types: [...row.types],
  annotationStructure: createMockAnnotationStructure(),
  content: `请根据输入图像 {image} 完成${row.name}，图像尺寸为 {image_width} × {image_height}。\n\n输出格式：\n{schema}\n\n要求：\n1. 仅返回合法 JSON 对象，不输出额外解释。\n2. 只标注图像中清晰可确认的目标。\n3. 使用平台定义的类别和属性枚举。`,
}));
let nextId = 36;

/** 按 ID 查找运行期记录，不存在时返回面向用户的错误。 */
function requireRecord(id: string): PromptTemplateDetail {
  const record = records.find((row) => row.id === id);
  // 删除后直达旧地址也应提示不存在，不能回填其他记录。
  if (!record) throw new Error(i18n.global.t("promptTemplate.notFound"));
  return record;
}
/** 参数为模版 ID；返回隔离的详情，避免编辑草稿修改源数据。 */
export async function getPromptTemplateDetailApi(
  id: string,
): Promise<PromptTemplateDetail> {
  const record = requireRecord(id);
  return { ...record, types: [...record.types] };
}
/** 参数为原始表单数据；创建独立 ID，返回新建详情。 */
export async function createPromptTemplateApi(
  data: PromptTemplatePayload,
): Promise<PromptTemplateDetail> {
  const record: PromptTemplateDetail = {
    ...data,
    types: [...data.types],
    id: String(nextId++).padStart(6, "0"),
    createdAt: new Date().toISOString(),
    creatorName: i18n.global.t("promptTemplate.mockCreator"),
  };
  records.unshift(record);
  return getPromptTemplateDetailApi(record.id);
}
/** 参数为 ID 和原始表单数据；仅替换可编辑字段，保留创建信息。 */
export async function updatePromptTemplateApi(
  id: string,
  data: PromptTemplatePayload,
): Promise<void> {
  const record = requireRecord(id);
  Object.assign(record, {
    name: data.name,
    types: [...data.types],
    content: data.content,
    description: data.description,
    annotationStructure: data.annotationStructure,
  });
}
/** 参数为待删除 ID；成功后从运行期集合移除，返回空结果。 */
export async function deletePromptTemplateApi(id: string): Promise<void> {
  requireRecord(id);
  records.splice(
    records.findIndex((row) => row.id === id),
    1,
  );
}
/** 独立复制接口，按源 ID 创建新记录并返回副本详情及独立 ID。 */
export async function copyPromptTemplateApi(
  id: string,
): Promise<PromptTemplateDetail> {
  const source = requireRecord(id);
  return createPromptTemplateApi({
    name: i18n.global.t("promptTemplate.copyName", { name: source.name }),
    types: source.types,
    content: source.content,
    description: source.description,
    annotationStructure: source.annotationStructure,
  });
}

/** UI mock：以原文加后缀模拟校验结果；真实边界校验须由后续服务端实现。 */
export interface PromptOptimizationResult {
  content: string;
  annotationStructure: AnnotationStructureModel;
}
export function optimizePromptApi(
  content: string,
  signal: AbortSignal,
): Promise<PromptOptimizationResult> {
  return new Promise((resolve, reject) => {
    /** 退出页面时终止等待，避免覆盖其他记录。 */
    function abort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve({
        content: `${content.trim()}-ai一校验优化`,
        annotationStructure: createMockAnnotationStructure(),
      });
    }, 6000);
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
  });
}

export interface PromptTemplateTestPayload {
  draft: PromptTemplatePayload;
  image: File;
}

/** 仅在点击执行时调用；模拟模型处理约 10 秒，返回未经转换的原文。 */
export function testPromptTemplateApi(
  payload: PromptTemplateTestPayload,
  signal: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    // 页面离开后取消定时器，不让过期结果更新已销毁组件。
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", handleAbort);
      // 仅返回 data.text，保持 JSON 原文，不把响应包装展示给用户。
      const response = { data: { text: createMockAnnotationResult(payload) } };
      resolve(response.data.text);
    }, 10_000);
    /** 清理运行期模拟请求，并向调用方提供标准取消信号。 */
    function handleAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal.addEventListener("abort", handleAbort, { once: true });
  });
}

/** AI 优化时提取的标注对象与输出结构示例，不依赖测试图片。 */
function createMockAnnotationStructure(): AnnotationStructureModel {
  return {
    labels: ["car", "traffic_sign", "barrier"].map((name) => ({
      id: name,
      name,
      properties: [
        {
          id: "label",
          name: "label 固定值",
          type: "string",
          desc: `目标标签固定为 ${name}。`,
        },
        {
          id: "judgment",
          name: "判定",
          type: "emnu",
          desc: "请选择与图像可见信息一致的判定值。",
          options: ["存在", "不存在", "无法确定"],
        },
        {
          id: "score",
          name: "score",
          type: "number",
          desc: "目标识别的置信度，取值范围为 0 到 1。",
        },
        ...(name === "barrier"
          ? [
              {
                id: "exclude",
                name: "排除规则",
                type: "emnu" as const,
                desc: "用于排除不满足标注条件的目标。",
                options: [
                  { value: "occluded", label: "严重遮挡" },
                  { value: "incomplete", label: "目标不完整" },
                ],
              },
            ]
          : []),
      ],
    })),
  };
}
/** 样本测试返回 JSON 原文，提供长结果以验收滚动，不生成 Markdown。 */
function createMockAnnotationResult(
  payload: PromptTemplateTestPayload,
): string {
  return JSON.stringify(
    {
      image: payload.image.name,
      objects: Array.from({ length: 24 }, (_, index) => ({
        id: `target-${index + 1}`,
        category: index % 2 ? "person" : "vehicle",
        bbox: [index * 5, index * 3, index * 5 + 80, index * 3 + 100],
        confidence: 0.92,
        attributes: { visible: true, occluded: false },
      })),
    },
    null,
    2,
  );
}
