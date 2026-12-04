import { IMAGE_ANNOTATION_LABELS } from "@/components/annotation/labelColors";
import {
  environmentAttributeOptions,
  helmetOptions,
  maskOptions,
  occlusionOptions,
  openDoorOptions,
  roadAttributeOptions,
} from "@/views/image-annotation-workbench/annotationAttributes";

export interface PromptSystemVariable {
  indexLabel: string;
  key: "image" | "image_width" | "image_height" | "schema";
  token: string;
  typeLabel: string;
  descriptionKey: string;
  exampleText?: string;
  schemaJson?: string;
}

export interface PromptVariableRuntimeContext {
  imageName: string;
  width: number;
  height: number;
}

const VARIABLE_PATTERN = /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;

/** 由当前 2D 工作台已实现的标签、坐标系与属性枚举派生标准 JSON Schema。 */
export const WORKBENCH_2D_RESULT_SCHEMA = {
  type: "object",
  required: ["objects", "tags", "caption"],
  additionalProperties: false,
  properties: {
    objects: {
      type: "array",
      description: "检测目标列表",
      items: {
        type: "object",
        required: ["label", "labelName", "bbox", "attributes"],
        additionalProperties: false,
        properties: {
          label: {
            type: "string",
            enum: [...IMAGE_ANNOTATION_LABELS],
          },
          labelName: {
            type: "string",
            description: "对象名称，如 小轿车1",
          },
          bbox: {
            type: "array",
            minItems: 4,
            maxItems: 4,
            items: { type: "number" },
            description: "当前图片绝对像素 [x1, y1, x2, y2]",
          },
          attributes: {
            type: "object",
            required: ["occlusion"],
            additionalProperties: false,
            properties: {
              occlusion: {
                type: "string",
                enum: [...occlusionOptions],
              },
              licensePlate: {
                type: "string",
                description: "仅 label=小轿车 时填写，无法辨认填空字符串",
              },
              openDoors: {
                type: "array",
                items: {
                  type: "string",
                  enum: [...openDoorOptions],
                },
                description: "仅 label=小轿车 时填写",
              },
              wearsMask: {
                type: "string",
                enum: [...maskOptions],
                description: "仅 label=行人 时填写",
              },
              wearsHelmet: {
                type: "string",
                enum: [...helmetOptions],
                description: "仅 label=摩托车 时填写",
              },
              score: {
                type: ["number", "null"],
                minimum: 0,
                maximum: 1,
              },
            },
          },
        },
      },
    },
    tags: {
      type: "object",
      required: [
        "weather",
        "timeOfDay",
        "lighting",
        "roadCondition",
        "roadType",
        "trafficFlow",
        "sceneComplexity",
        "intersectionType",
        "laneCount",
      ],
      additionalProperties: false,
      properties: {
        weather: {
          type: "string",
          enum: [...environmentAttributeOptions.weather],
        },
        timeOfDay: {
          type: "string",
          enum: [...environmentAttributeOptions.timeOfDay],
        },
        lighting: {
          type: "string",
          enum: [...environmentAttributeOptions.lighting],
        },
        roadCondition: {
          type: "string",
          enum: [...environmentAttributeOptions.roadCondition],
        },
        roadType: { type: "string", enum: [...roadAttributeOptions.roadType] },
        trafficFlow: {
          type: "string",
          enum: [...roadAttributeOptions.trafficFlow],
        },
        sceneComplexity: {
          type: "string",
          enum: [...roadAttributeOptions.sceneComplexity],
        },
        intersectionType: {
          type: "string",
          enum: [...roadAttributeOptions.intersectionType],
        },
        laneCount: { type: ["integer", "null"], minimum: 1 },
      },
    },
    caption: {
      type: "string",
      description: "中文图像场景描述",
    },
  },
} as const;

export const WORKBENCH_2D_SCHEMA_JSON = JSON.stringify(
  WORKBENCH_2D_RESULT_SCHEMA,
  null,
  2,
);

/** 平台固定的系统变量清单，新建与编辑提示词时统一受此契约约束。 */
export const PROMPT_SYSTEM_VARIABLES: readonly PromptSystemVariable[] = [
  {
    indexLabel: "01",
    key: "image",
    token: "{image}",
    typeLabel: "string",
    descriptionKey: "promptTemplates.variables.items.image.description",
    exampleText: "road_sample_001.jpg",
  },
  {
    indexLabel: "02",
    key: "image_width",
    token: "{image_width}",
    typeLabel: "number",
    descriptionKey: "promptTemplates.variables.items.imageWidth.description",
    exampleText: "768",
  },
  {
    indexLabel: "03",
    key: "image_height",
    token: "{image_height}",
    typeLabel: "number",
    descriptionKey: "promptTemplates.variables.items.imageHeight.description",
    exampleText: "432",
  },
  {
    indexLabel: "04",
    key: "schema",
    token: "{schema}",
    typeLabel: "JSON Schema",
    descriptionKey: "promptTemplates.variables.items.schema.description",
    schemaJson: WORKBENCH_2D_SCHEMA_JSON,
  },
];

const SYSTEM_VARIABLE_KEYS = new Set<string>(
  PROMPT_SYSTEM_VARIABLES.map((item) => item.key),
);

/** 按出现顺序提取正文中的去重变量名，保持统计口与高亮一致。 */
export function extractPromptVariables(prompt: string): string[] {
  const names = new Set<string>();
  for (const match of prompt.matchAll(VARIABLE_PATTERN)) {
    const name = match[1];
    if (name) names.add(name);
  }
  return [...names];
}

/** 判断变量名是否为平台内置系统变量。 */
export function isSystemPromptVariable(name: string): boolean {
  return SYSTEM_VARIABLE_KEYS.has(name);
}

/** 按变量占位拆分正文片段，供编辑器底层的等宽高亮渲染使用。 */
export function splitPromptHighlightSegments(prompt: string): Array<{
  text: string;
  variable?: "system" | "custom";
}> {
  const segments: Array<{ text: string; variable?: "system" | "custom" }> = [];
  let cursor = 0;
  for (const match of prompt.matchAll(VARIABLE_PATTERN)) {
    const index = match.index ?? 0;
    const token = match[0];
    const name = match[1] ?? "";
    if (index > cursor) {
      segments.push({ text: prompt.slice(cursor, index) });
    }
    segments.push({
      text: token,
      variable: isSystemPromptVariable(name) ? "system" : "custom",
    });
    cursor = index + token.length;
  }
  if (cursor < prompt.length) {
    segments.push({ text: prompt.slice(cursor) });
  }
  return segments;
}

/** 在测试调用与推理前替换系统变量，未传入有效尺寸时保留原占位。 */
export function resolvePromptSystemVariables(
  prompt: string,
  context: PromptVariableRuntimeContext,
): string {
  let resolved = prompt;
  if (context.imageName.trim()) {
    resolved = resolved.replace(/\{image\}/g, context.imageName.trim());
  }
  if (context.width > 0) {
    resolved = resolved.replace(/\{image_width\}/g, String(context.width));
  }
  if (context.height > 0) {
    resolved = resolved.replace(/\{image_height\}/g, String(context.height));
  }
  return resolved.replace(/\{schema\}/g, WORKBENCH_2D_SCHEMA_JSON);
}
