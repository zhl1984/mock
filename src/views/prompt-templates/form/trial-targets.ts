type ImageSize = { width: number; height: number };

/** Only JSON objects can supply a target or its named attributes. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Convert the established pixel XYXY format to positions over the preview. */
export function parseTrialTargets(
  output: string,
  { width, height }: ImageSize,
) {
  if (!output || !width || !height) return [];
  let data: unknown;
  try {
    const trimmed = output.trim();
    data = JSON.parse(
      trimmed.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1"),
    );
  } catch {
    // Plain text is a valid test result and remains visible in the output area.
    return [];
  }
  const objects: unknown[] = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.objects)
      ? data.objects
      : [];
  return objects.flatMap((object) => {
    if (!isRecord(object)) return [];
    const { bbox, label, attributes, ...fields } = object;
    if (!Array.isArray(bbox) || bbox.length !== 4) return [];
    const [x1, y1, x2, y2]: unknown[] = bbox;
    const isCoordinate = (value: unknown): value is number =>
      typeof value === "number" && Number.isFinite(value);
    // Skip invalid coordinates rather than implying a box the model did not return.
    if (
      !isCoordinate(x1) ||
      !isCoordinate(y1) ||
      !isCoordinate(x2) ||
      !isCoordinate(y2) ||
      x1 < 0 ||
      y1 < 0 ||
      x2 > width ||
      y2 > height ||
      x1 >= x2 ||
      y1 >= y2
    )
      return [];
    return [
      {
        label: typeof label === "string" ? label : "",
        attributes: Object.entries({
          ...fields,
          ...(isRecord(attributes) ? attributes : {}),
        })
          .filter(([, value]) => value != null)
          .map(
            ([name, value]) =>
              [
                name,
                typeof value === "string" ? value : JSON.stringify(value),
              ] as const,
          ),
        style: {
          left: `${(x1 / width) * 100}%`,
          top: `${(y1 / height) * 100}%`,
          width: `${((x2 - x1) / width) * 100}%`,
          height: `${((y2 - y1) / height) * 100}%`,
        },
      },
    ];
  });
}
