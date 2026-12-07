type ImageSize = { width: number; height: number };

/** Only JSON objects can supply a target or its named attributes. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Preview responses may be wrapped in a Markdown JSON block. */
function unwrapJson(output: string): string {
  return output.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
}

/** Accept both the detection array and the legacy objects wrapper. */
function readObjects(data: unknown): unknown[] | undefined {
  if (Array.isArray(data)) return data;
  return isRecord(data) && Array.isArray(data.objects)
    ? data.objects
    : undefined;
}

/** JSON coordinates must be finite numbers to survive serialization unchanged. */
function isCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Read detection JSON, including the known malformed bbox_2d alias. */
function readTrialObjects(output: string): unknown[] | undefined {
  // Recover the observed missing bracket in bbox_2d while consuming other JSON strings whole.
  const json = unwrapJson(output).replace(
    /("bbox_2d"\s*:\s*)(?=-?\d[^{}[\]"]*\])|"(?:[^"\\]|\\.)*"/g,
    (token, key: string | undefined) => (key ? key + "[" : token),
  );
  try {
    return readObjects(JSON.parse(json));
  } catch {
    // Truncated or otherwise invalid JSON cannot represent a successful trial.
    return undefined;
  }
}

/** Format the detection result in model-input pixels for display and copying. */
export function formatDetectionOutput(
  output: string,
  normalized?: ImageSize & { grid: number },
): string | undefined {
  const objects = readTrialObjects(output);
  if (!objects) return undefined;
  const targets = [];
  for (const object of objects) {
    if (!isRecord(object)) return undefined;
    const labelName = object.labelName ?? object.label;
    const bbox = object.bbox ?? object.bbox_2d;
    // Reject the whole result so a malformed target cannot silently disappear.
    if (
      typeof labelName !== "string" ||
      !labelName.trim() ||
      !Array.isArray(bbox) ||
      bbox.length !== 4 ||
      !bbox.every(isCoordinate)
    )
      return undefined;
    if (
      normalized &&
      bbox.some((coordinate) => coordinate < 0 || coordinate > normalized.grid)
    )
      return undefined;
    // X and Y use independent scales because grid alignment can change the request aspect ratio.
    targets.push({
      labelName,
      bbox: normalized
        ? bbox.map(
            (coordinate, index) =>
              (coordinate *
                (index % 2 === 0 ? normalized.width : normalized.height)) /
              normalized.grid,
          )
        : bbox,
    });
  }
  return JSON.stringify(targets, null, 2);
}

/** Map model XYXY positions to percentages of the rendered image. */
export function parseTrialTargets(
  output: string,
  input: ImageSize,
  grid?: number,
) {
  // Both axes share the range for normalized outputs. Pixels use request dimensions.
  const width = grid ?? input.width;
  const height = grid ?? input.height;
  if (!output || !width || !height) return [];
  const objects = readTrialObjects(output) ?? [];
  return objects.flatMap((object) => {
    if (!isRecord(object)) return [];
    const { bbox, bbox_2d, label, attributes, ...fields } = object;
    const coordinates = bbox ?? bbox_2d;
    if (!Array.isArray(coordinates) || coordinates.length !== 4) return [];
    const [x1, y1, x2, y2]: unknown[] = coordinates;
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
