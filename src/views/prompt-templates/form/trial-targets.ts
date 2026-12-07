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

/** 尽量提取模型输出中的 JSON 主体，兼容代码块包裹、前导未闭合围栏、bbox 缺左括号与尾逗号。 */
function extractJsonCandidate(output: string): string {
  const trimmed = output.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(trimmed);
  const unwrapped = fenced?.[1]
    ? fenced[1].trim()
    : trimmed.replace(/^```(?:json)?\s*/i, "");
  // 修复缺失左方括号的 bbox/bbox_2d 数组（跳过引号内字符串字面量）。
  const fixedBoxes = unwrapped.replace(
    /("(?:bbox|bbox_2d)"\s*:\s*)(?=-?\d[^{}[\]"]*\])|"(?:[^"\\]|\\.)*"/g,
    (token, key: string | undefined) => (key ? key + "[" : token),
  );
  // 移除对象或数组结束符前的多余尾逗号，同样跳过字符串字面量。
  return fixedBoxes.replace(
    /"(?:[^"\\]|\\.)*"|,\s*([}\]])/g,
    (token, closer: string | undefined) => closer ?? token,
  );
}

/** 按 JSON 字符串与大括号配对扫描完整对象片段，未闭合（被截断）时返回 undefined。 */
function extractBalancedObject(
  source: string,
  openBraceIndex: number,
): { json: string; endIndex: number } | undefined {
  if (source[openBraceIndex] !== "{") return undefined;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = openBraceIndex; i < source.length; i++) {
    const ch = source[i]!;
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return { json: source.slice(openBraceIndex, i + 1), endIndex: i + 1 };
      }
    }
  }
  return undefined;
}

/** 从截断或不完整的模型 JSON 响应中抢救已完整的 objects、tags 与 caption 字段。 */
function recoverPartialTrialObject(
  source: string,
): Record<string, unknown> | undefined {
  const objectsMatch = /"objects"\s*:\s*\[/.exec(source);
  const trimmedStart = source.trimStart();
  const arrayStart = objectsMatch
    ? objectsMatch.index + objectsMatch[0].length
    : trimmedStart.startsWith("[")
      ? source.length - trimmedStart.length + 1
      : -1;

  const objects: unknown[] = [];
  let objectsEnd = arrayStart;
  if (arrayStart >= 0) {
    let i = arrayStart;
    while (i < source.length) {
      const ch = source[i]!;
      if (ch === "]") {
        objectsEnd = i + 1;
        break;
      }
      if (ch === "{") {
        const balanced = extractBalancedObject(source, i);
        if (!balanced) {
          objectsEnd = i;
          break;
        }
        try {
          const item = JSON.parse(balanced.json) as unknown;
          if (isRecord(item)) objects.push(item);
        } catch {
          // 跳过语法异常的单项，继续检查后续已完整闭合的目标对象。
        }
        i = balanced.endIndex;
        objectsEnd = i;
        continue;
      }
      i++;
    }
  }

  let tags: Record<string, unknown> | undefined;
  const tagsMatch = /"tags"\s*:\s*\{/.exec(source);
  if (tagsMatch) {
    const balancedTags = extractBalancedObject(
      source,
      tagsMatch.index + tagsMatch[0].length - 1,
    );
    if (balancedTags) {
      try {
        const parsedTags = JSON.parse(balancedTags.json) as unknown;
        if (isRecord(parsedTags)) tags = parsedTags;
      } catch {
        // 忽略损坏的 tags 块。
      }
    }
  }

  const parseTopStringField = (key: "caption" | "description") => {
    const pattern = new RegExp(`"${key}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`, "g");
    for (const match of source.matchAll(pattern)) {
      const idx = match.index ?? 0;
      if (arrayStart >= 0 && idx >= arrayStart && idx < objectsEnd) continue;
      try {
        const val = JSON.parse(match[1]!) as unknown;
        if (typeof val === "string") return val;
      } catch {
        // 忽略无法解码的字符串字面量。
      }
    }
    return undefined;
  };

  const caption = parseTopStringField("caption");
  const description = parseTopStringField("description");

  if (
    !objects.length &&
    !tags &&
    caption === undefined &&
    description === undefined
  ) {
    return undefined;
  }

  return {
    ...(objects.length ? { objects } : {}),
    ...(tags ? { tags } : {}),
    ...(caption !== undefined ? { caption } : {}),
    ...(description !== undefined ? { description } : {}),
  };
}

/** 安全尝试解析 JSON，失败时返回 undefined。 */
function tryParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** 若模型返回了双重 JSON 编码的字符串，则进一步解包其内部对象或数组。 */
function unwrapDoubleEncodedJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return value;
  const nested = tryParseJson(extractJsonCandidate(trimmed));
  return nested !== undefined ? nested : value;
}

/** 宽松解析模型测试输出：兼容围栏、说明文字、尾逗号、双重编码字符串以及截断 JSON 抢救。 */
function readResilientTrialJson(output: string): unknown {
  const direct = readTrialJson(output);
  if (direct !== undefined) return unwrapDoubleEncodedJson(direct);

  const candidate = extractJsonCandidate(output);
  const parsed = tryParseJson(candidate);
  if (parsed !== undefined) return unwrapDoubleEncodedJson(parsed);

  const braceStart = candidate.indexOf("{");
  const bracketStart = candidate.indexOf("[");
  const containerStart =
    braceStart >= 0 && bracketStart >= 0
      ? Math.min(braceStart, bracketStart)
      : Math.max(braceStart, bracketStart);
  if (containerStart >= 0) {
    const closeChar = candidate[containerStart] === "{" ? "}" : "]";
    const containerEnd = candidate.lastIndexOf(closeChar);
    if (containerEnd > containerStart) {
      const sliced = tryParseJson(
        candidate.slice(containerStart, containerEnd + 1),
      );
      if (sliced !== undefined) return unwrapDoubleEncodedJson(sliced);
    }
  }

  return recoverPartialTrialObject(candidate);
}

/** 将转换后的原始图像坐标保留两位小数，消除浮点运算尾差并保持整数不变。 */
function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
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
  const value = readResilientTrialJson(output);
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
      box = [
        roundCoordinate(x1 * sx),
        roundCoordinate(y1 * sy),
        roundCoordinate((x2 - x1) * sx),
        roundCoordinate((y2 - y1) * sy),
      ] as const;
    }
    const categoryId = categories.get(name) ?? categories.size + 1;
    categories.set(name, categoryId);
    return [
      {
        ...fields,
        ...(typeof labelName === "string" ? { labelName } : {}),
        image_id: 1,
        category_id: categoryId,
        ...(box
          ? { bbox: box, area: roundCoordinate(box[2] * box[3]), iscrowd: 0 }
          : {}),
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
  const objects = readObjects(readResilientTrialJson(output)) ?? [];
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
