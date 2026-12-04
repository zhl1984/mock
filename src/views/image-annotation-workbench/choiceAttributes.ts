import type {
  AnnotationChoiceFields,
  AnnotationChoiceValue,
  AnnotationSequence,
  ImageAnnotationResult,
} from "./types";

/** 回填已配置的默认项，并移除旧类别的字段和已失效的选项。 */
export function normalizeChoiceAttributes(
  fields: AnnotationChoiceFields,
  label: string,
  values?: Record<string, AnnotationChoiceValue>,
): Record<string, AnnotationChoiceValue> | undefined {
  const definitions = fields[label];
  if (!definitions) return undefined;
  const normalized: Record<string, AnnotationChoiceValue> = {};
  for (const field of definitions) {
    const saved = values?.[field.key];
    if (field.multiple) {
      const options = field.options.filter(
        (option) => Array.isArray(saved) && saved.includes(option),
      );
      if (options.length) normalized[field.key] = options;
      else if (field.defaultToFirst && field.options[0] !== undefined)
        normalized[field.key] = [field.options[0]];
      continue;
    }
    const value =
      typeof saved === "string" && field.options.includes(saved)
        ? saved
        : field.defaultToFirst
          ? field.options[0]
          : undefined;
    if (value !== undefined) normalized[field.key] = value;
  }
  return normalized;
}

/** 将项目的属性规则应用于新建对象、粘贴对象及旧快照。 */
export function applyChoiceAttributes<
  T extends Pick<
    ImageAnnotationResult,
    "label" | "choiceAttributes" | "occlusion" | "subLines"
  >,
>(result: T, fields: AnnotationChoiceFields): T {
  const definitions = fields[result.label] ?? [];
  const subLineFields = definitions.filter(
    (field) => field.scope === "subLine",
  );
  const originalFields = result.subLines
    ? {
        [result.label]: definitions.filter(
          (field) => field.scope !== "subLine",
        ),
      }
    : fields;
  return {
    ...result,
    occlusion: undefined,
    choiceAttributes: normalizeChoiceAttributes(
      originalFields,
      result.label,
      result.choiceAttributes,
    ),
    subLines: result.subLines?.map((subLine) => ({
      ...subLine,
      choiceAttributes:
        normalizeChoiceAttributes(
          { [result.label]: subLineFields },
          result.label,
          subLine.choiceAttributes,
        ) ?? {},
    })),
  };
}

/** 补齐旧快照的默认值，保持已保存的基线和撤销记录独立。 */
export function applySequenceChoiceAttributes(
  sequence: AnnotationSequence,
  fields: AnnotationChoiceFields,
): AnnotationSequence {
  const normalizeFrames = (frames: Record<number, ImageAnnotationResult>) =>
    Object.fromEntries(
      Object.entries(frames).map(([frame, result]) => [
        frame,
        applyChoiceAttributes(result, fields),
      ]),
    );
  return {
    globals: sequence.globals.map((result) =>
      applyChoiceAttributes(result, fields),
    ),
    tracks: sequence.tracks.map((track) => ({
      ...track,
      keyframes: normalizeFrames(track.keyframes),
      interpolated: normalizeFrames(track.interpolated),
    })),
  };
}
