import { readMockStorage } from "@/api/mock-storage";
import { llmText } from "./messages";

/** 仅列出明确声明图片和空间输出能力的服务，designOnly明确区分模拟服务。 */
export interface LlmImageModelOption {
  id: string;
  name: string;
  designOnly: boolean;
}

/** 适配未来模型管理能力声明；现有无能力字段的生产模型不凭名称猜测兼容性。 */
function isOptions(value: unknown): value is LlmImageModelOption[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => {
      if (!item || typeof item !== "object") return false;
      const option = item as Record<string, unknown>;
      return (
        typeof option.id === "string" &&
        typeof option.name === "string" &&
        typeof option.designOnly === "boolean"
      );
    })
  );
}

/** 本轮独立模拟能力列表经mock-storage读取，真实模型管理接口保持原有调用。 */
export async function getLlmImageModelOptions(): Promise<
  LlmImageModelOption[]
> {
  const values = await readMockStorage("llm-image-model-options-v2", isOptions);
  return structuredClone(
    values ?? [
      { id: "design-vision", name: llmText("designModel"), designOnly: true },
    ],
  );
}
