import { readMockStorage } from "@/api/mock-storage";
import { readJsonPath } from "./mapping";
import type { LlmResultMapping } from "./types";

/** 管理员维护的服务及解析协议；项目创建时冻结版本和完整字段。 */
export interface LlmImageSystemConfig {
  version: number;
  modelId: string;
  modelName: string;
  mapping: LlmResultMapping;
  designOnly: boolean;
  /** 可选后台相对路径，缺省时关闭结构预览，不影响普通项目创建。 */
  promptStructureEndpoint?: string;
}

/** 检查协议字段及路径语法，避免空几何契约或可执行表达式流入项目。 */
function isMapping(value: unknown): value is LlmResultMapping {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const mapping = value as Record<string, unknown>;
  const paths = [
    "objectsPath",
    "labelPath",
    "geometryPath",
    "attributesPath",
    "tagsPath",
    "captionPath",
  ];
  if (
    !paths.every((key) => typeof mapping[key] === "string") ||
    // 枚举先校验真实类型，数组等可字符串化值不能冒充协议字段。
    typeof mapping.geometry !== "string" ||
    typeof mapping.coordinateFormat !== "string" ||
    typeof mapping.coordinateSpace !== "string" ||
    !["rectangle", "polygon", "point", "skeleton"].includes(mapping.geometry) ||
    !["xyxy", "xywh"].includes(mapping.coordinateFormat) ||
    !["pixels", "normalized"].includes(mapping.coordinateSpace)
  )
    return false;
  // 纯语义输出可以不声明目标；声明目标时类别及几何路径必须完整。
  if (
    String(mapping.objectsPath).trim() &&
    (!String(mapping.labelPath).trim() || !String(mapping.geometryPath).trim())
  )
    return false;
  try {
    // 复用结果读取器的路径白名单，管理员配置与实际解析采用相同语法。
    for (const key of paths) readJsonPath(null, mapping[key] as string);
    return true;
  } catch {
    // 路径解析抛错代表协议无效，交由存储层给出明确配置错误。
    return false;
  }
}

/** 限制为后台绝对相对路径，不允许协议、查询、转义、空白或目录穿越。 */
function isPromptStructureEndpoint(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\/[A-Za-z0-9_~./-]+$/.test(value) &&
    !value.startsWith("//") &&
    !value.includes("..")
  );
}

/** 版本必须是正整数，服务身份必须由管理员明确填写，不能从候选推断。 */
function isSystemConfig(value: unknown): value is LlmImageSystemConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const config = value as Record<string, unknown>;
  return (
    typeof config.version === "number" &&
    Number.isSafeInteger(config.version) &&
    config.version > 0 &&
    typeof config.modelId === "string" &&
    config.modelId.trim().length > 0 &&
    typeof config.modelName === "string" &&
    config.modelName.trim().length > 0 &&
    typeof config.designOnly === "boolean" &&
    (!Object.prototype.hasOwnProperty.call(config, "promptStructureEndpoint") ||
      isPromptStructureEndpoint(config.promptStructureEndpoint)) &&
    isMapping(config.mapping)
  );
}

/**
 * 读取管理员指定的服务与解析协议，返回与存储独立的可冻结快照。
 * 本地使用已配置文件，静态构建使用明确打包的设计样例；缺失及损坏均失败。
 * 不回退候选第一项，也不为未配置的生产环境推测模型或协议。
 */
export async function getLlmImageSystemConfig(): Promise<LlmImageSystemConfig> {
  const config = await readMockStorage(
    "llm-image-system-config-v1",
    isSystemConfig,
  );
  if (!config) throw new Error("大模型系统配置未配置，请联系管理员");
  return structuredClone(config);
}
