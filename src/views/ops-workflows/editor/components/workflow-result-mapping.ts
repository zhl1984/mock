import { previewLlmResult } from "@/api/llm-image-project/mapping";
import type {
  JsonValue,
  LlmResultMapping,
} from "@/api/llm-image-project/types";
import type { WorkflowNode } from "@/api/ops-workflows";

export const mappingPaths = [
  "objectsPath",
  "labelPath",
  "geometryPath",
  "attributesPath",
  "tagsPath",
  "captionPath",
] as const;
export const mappingChoices = {
  geometry: ["rectangle", "polygon", "point", "skeleton"],
  coordinateFormat: ["xyxy", "xywh"],
  coordinateSpace: ["pixels", "normalized"],
} as const;

/** Ignore invalid historical bindings and preserve stable target label IDs. */
export function workflowLabelBindings(
  value: string | number | undefined,
): Record<string, string> {
  try {
    const data: unknown = JSON.parse(String(value ?? "{}"));
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    return Object.fromEntries(
      Object.entries(data).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return {};
  }
}

/** Apply the 2D workbench parser and report model labels without a template mapping. */
export function mapWorkflowResponse(
  raw: string,
  fields: WorkflowNode["params"],
  width: number,
  height: number,
  original = { width, height },
) {
  const value: JsonValue = JSON.parse(raw);
  const mapping: LlmResultMapping = {
    objectsPath: String(fields.objectsPath ?? ""),
    labelPath: String(fields.labelPath ?? ""),
    geometryPath: String(fields.geometryPath ?? ""),
    attributesPath: String(fields.attributesPath ?? ""),
    tagsPath: String(fields.tagsPath ?? ""),
    captionPath: String(fields.captionPath ?? ""),
    geometry:
      fields.geometry === "polygon" ||
      fields.geometry === "point" ||
      fields.geometry === "skeleton"
        ? fields.geometry
        : "rectangle",
    coordinateFormat: fields.coordinateFormat === "xywh" ? "xywh" : "xyxy",
    coordinateSpace:
      fields.coordinateSpace === "normalized" ? "normalized" : "pixels",
  };
  const bindings = Object.assign(
    Object.create(null) as Record<string, string>,
    workflowLabelBindings(fields.templateMappings),
  );
  const parsed = previewLlmResult(value, mapping, width, height, bindings);
  const scaleX = original.width / width,
    scaleY = original.height / height;
  const unmapped = new Set<string>();
  const objects = parsed.objects.flatMap((object) => {
    if (fields.labelTemplateId && !object.mappedLabel) {
      unmapped.add(object.label);
      return [];
    }
    const [left, top, right, bottom] = object.bbox;
    return [
      {
        ...object,
        bbox: [left * scaleX, top * scaleY, right * scaleX, bottom * scaleY],
        points: object.points?.map(({ x, y }) => ({
          x: x * scaleX,
          y: y * scaleY,
        })),
      },
    ];
  });
  return { ...parsed, objects, unmapped: [...unmapped] };
}
