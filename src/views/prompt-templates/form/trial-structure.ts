import {
  getLlmPromptStructurePreview,
  type PromptPreviewField,
  type PromptPreviewSection,
  type PromptStructurePreview,
} from "@/api/llm-image-project/prompt-preview";
import { resolvePromptSystemVariables } from "./prompt-variables";

interface Schema {
  type?: string | string[];
  description?: string;
  enum?: PromptPreviewField["enumValues"];
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
}

/** Preserve nested fields and item enums from an embedded JSON schema. */
function schemaFields(schema: Schema): PromptPreviewField[] {
  return Object.entries(schema.properties ?? {}).map(([name, field]) => {
    const children = schemaFields(field.items ?? field);
    return {
      name,
      type: [field.type ?? "unknown"].flat().join(" | "),
      required: schema.required?.includes(name) ?? false,
      description: field.description,
      enumValues: field.enum ?? field.items?.enum,
      children,
    };
  });
}

/** Find a schema anywhere in the submitted prompt, including expanded system variables. */
export function readTrialSchema(prompt: string): PromptPreviewField[] {
  // Skip quoted braces and enumerate balanced objects from the outside in.
  const starts: number[] = [];
  const candidates: [number, number][] = [];
  for (const match of prompt.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)) {
    if (match[0] === "{") starts.push(match.index);
    if (match[0] === "}") {
      const start = starts.pop();
      if (start !== undefined) candidates.push([start, match.index + 1]);
    }
  }
  for (const [start, end] of candidates.sort(([a], [b]) => a - b)) {
    try {
      const schema = JSON.parse(prompt.slice(start, end)) as Schema;
      if (schema.properties && typeof schema.properties === "object")
        return schemaFields(schema);
    } catch {
      // Braces can also delimit examples or unresolved variables.
    }
  }
  return [];
}

/** Extract explicit category blocks and their slash-delimited options from prose templates. */
export function readCategorySections(prompt: string): PromptPreviewSection[] {
  const sections: PromptPreviewSection[] = [];
  let current: PromptPreviewSection | undefined;
  for (const line of prompt.split(/\r?\n/)) {
    // Support both legacy `===== 类别1：人体` and compiled `### 类别 1：人体（...）` headings.
    const category =
      /^\s*(?:=+|#{3,4})\s*类别\s*\d*\s*[：:]\s*([^（(=]+?)(?:\s*[（(=]|\s*$)/.exec(
        line,
      );
    if (category?.[1]) {
      current = { title: category[1].trim(), fields: [] };
      sections.push(current);
      continue;
    }
    // A new top-level heading (`【...】` or `# / ##`) ends the category block before later sections.
    if (/^\s*(?:【|#{1,2}\s+)/.test(line)) {
      current = undefined;
      continue;
    }
    if (!current) continue;
    // Strip optional Markdown list markers (`- `, `* `, `• `) before parsing `name: opt1 / opt2`.
    const cleanLine = line.replace(/^\s*[-*•]\s+/, "");
    const attribute = /^\s*([^：:]+)[：:]\s*(.+)$/.exec(cleanLine);
    if (!attribute?.[1] || !attribute[2]) continue;
    const rawName = attribute[1].trim().replace(/^\*{1,2}|\*{1,2}$/g, "");
    // Skip prose helper lines such as `属性列表：` or `规则：`.
    if (!rawName || /^(?:属性列表|规则|注意|说明)$/.test(rawName)) continue;
    const options = attribute[2]
      .split(/\s*\/\s*/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (!options.length) continue;
    current.fields.push({
      name: rawName,
      type: "string",
      ...(options.length > 1
        ? { enumValues: options }
        : { description: options[0] }),
    });
  }
  return sections;
}

/** Expand category enums into sections and apply explicit label restrictions on attributes. */
export function schemaCategorySections(
  fields: PromptPreviewField[],
): PromptPreviewSection[] {
  const objects = fields.find(({ name }) => name === "objects")?.children;
  const labels = objects?.find(({ name }) => name === "label")?.enumValues;
  const attributes = objects?.find(
    ({ name }) => name === "attributes",
  )?.children;
  if (!labels || !attributes) return [];
  return labels.flatMap((label) => {
    if (typeof label !== "string") return [];
    return [
      {
        title: label,
        fields: attributes.filter((field) => {
          const restriction = field.description?.match(
            /仅\s*label\s*=\s*([^\s，。]+)/,
          )?.[1];
          return restriction === undefined || restriction === label;
        }),
      },
    ];
  });
}

/**
 * Extract structured sections synchronously from explicit schemas or category headings.
 * Expands `{schema}` upfront so prompts referencing the system schema resolve even before upload.
 */
export function extractLocalPromptStructure(
  prompt: string,
): PromptStructurePreview | undefined {
  const expanded = resolvePromptSystemVariables(prompt, {
    imageName: "",
    width: 0,
    height: 0,
  });
  const fields = readTrialSchema(expanded);
  const categories = readCategorySections(expanded);
  if (!fields.length && !categories.length) return undefined;
  return {
    source: "model",
    systemConfigVersion: 1,
    outputType: fields.length ? "object" : "array",
    sections: [
      ...categories,
      ...schemaCategorySections(fields),
      ...fields.map((field) => ({
        title: field.name,
        fields: field.children?.length ? field.children : [field],
      })),
    ],
    rules: [],
    issues: [],
  };
}

/**
 * Resolve annotation structure from explicit prompt syntax first, falling back to local mock preview.
 */
export async function resolvePromptStructure(
  prompt: string,
): Promise<PromptStructurePreview> {
  const local = extractLocalPromptStructure(prompt);
  if (local) return local;
  return getLlmPromptStructurePreview(prompt);
}
