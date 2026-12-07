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
function readTrialJson(output: string): unknown {
  // Recover the observed missing bracket in bbox_2d while consuming other JSON strings whole.
  const json = unwrapJson(output).replace(
    /("bbox_2d"\s*:\s*)(?=-?\d[^{}[\]"]*\])|"(?:[^"\\]|\\.)*"/g,
    (token, key: string | undefined) => (key ? key + "[" : token),
  );
  try {
    return JSON.parse(json) as unknown;
  } catch {
    // Truncated or otherwise invalid JSON cannot represent a successful trial.
    return undefined;
  }
}

/** Read the object list without changing model coordinates. */
function readTrialObjects(output: string): unknown[] | undefined {
  return readObjects(readTrialJson(output));
}

/** Export COCO instances in original-image pixels and retain task-specific fields. */
export function formatCocoOutput(
  output: string,
  sample: ImageSize & { name: string; original: ImageSize },
  grid?: number,
): string {
  const value = readTrialJson(output);
  const { objects, caption, description, ...imageFields } = isRecord(value)
    ? value
    : {};
  const categories = new Map<string, number>();
  const annotations = (readObjects(value) ?? []).flatMap((object) => {
    if (!isRecord(object)) return [];
    const { label, labelName, category, bbox, bbox_2d, ...fields } = object;
    const name = label ?? category ?? labelName;
    if (typeof name !== "string" || !name.trim()) return [];
    const coords = bbox ?? bbox_2d;
    const width = grid ?? sample.width;
    const height = grid ?? sample.height;
    // Classification-only results have no box. Reject malformed detection coordinates.
    let box;
    if (coords !== undefined) {
      if (!Array.isArray(coords) || coords.length !== 4) return [];
      const [x1, y1, x2, y2]: unknown[] = coords;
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
      const sx = sample.original.width / width;
      const sy = sample.original.height / height;
      box = [x1 * sx, y1 * sy, (x2 - x1) * sx, (y2 - y1) * sy] as const;
    }
    const categoryId = categories.get(name) ?? categories.size + 1;
    categories.set(name, categoryId);
    return [
      {
        ...fields,
        ...(typeof labelName === "string" ? { labelName } : {}),
        image_id: 1,
        category_id: categoryId,
        ...(box ? { bbox: box, area: box[2] * box[3], iscrowd: 0 } : {}),
      },
    ];
  });
  const text =
    caption ?? description ?? (value === undefined ? output.trim() : value);
  return JSON.stringify(
    {
      images: [
        {
          ...imageFields,
          ...(objects === undefined &&
          Array.isArray(value) &&
          !annotations.length
            ? { result: value }
            : {}),
          id: 1,
          file_name: sample.name,
          ...sample.original,
        },
      ],
      annotations: annotations.map((annotation, index) => ({
        ...annotation,
        id: index + 1,
      })),
      categories: Array.from(categories, ([name, id]) => ({ id, name })),
      ...(typeof text === "string" && text
        ? { captions: [{ id: 1, image_id: 1, caption: text }] }
        : {}),
    },
    null,
    2,
  );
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
