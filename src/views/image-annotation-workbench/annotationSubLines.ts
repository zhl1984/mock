import type { AnnotationSubLine, ImageAnnotationResult } from "./types";

type SubLinePatch = Pick<
  ImageAnnotationResult,
  "subLines" | "choiceAttributes"
>;

/** 分割时复制所在段的属性，合并时保留沿折线方向靠前的一段。 */
export function toggleSubLineSplit(
  result: ImageAnnotationResult,
  index: number,
): SubLinePatch {
  const subLines = result.subLines ?? [
    {
      endIndex: result.points!.length - 1,
      choiceAttributes: result.choiceAttributes ?? {},
    },
  ];
  const segmentIndex = subLines.findIndex(
    (segment) => segment.endIndex >= index,
  );
  const segment = subLines[segmentIndex]!;
  const next = [...subLines];
  if (segment.endIndex === index) {
    const following = next[segmentIndex + 1]!;
    next.splice(segmentIndex, 2, { ...segment, endIndex: following.endIndex });
    if (next.length === 1)
      return {
        subLines: undefined,
        choiceAttributes: {
          ...result.choiceAttributes,
          ...segment.choiceAttributes,
        },
      };
  } else {
    next.splice(segmentIndex, 0, { ...segment, endIndex: index });
  }
  return { subLines: next };
}

export function reverseSubLines(
  subLines: AnnotationSubLine[],
): AnnotationSubLine[] {
  const last = subLines[subLines.length - 1]!.endIndex;
  return subLines
    .map((segment, index) => ({
      ...segment,
      endIndex: last - (subLines[index - 1]?.endIndex ?? 0),
    }))
    .reverse();
}

/** 删除顶点后移除长度为零的子线，并在只剩一段时还原原线属性。 */
export function removeSubLineVertex(
  result: ImageAnnotationResult,
  index: number,
): SubLinePatch {
  if (!result.subLines) return {};
  const patch = isSubLineSplit(result, index)
    ? toggleSubLineSplit(result, index)
    : {};
  const subLines = "subLines" in patch ? patch.subLines : result.subLines;
  if (!subLines) return patch;
  const next = subLines
    .map((segment) => ({
      ...segment,
      endIndex: segment.endIndex - Number(segment.endIndex >= index),
    }))
    .filter(
      (segment, position, segments) =>
        segment.endIndex > (segments[position - 1]?.endIndex ?? 0),
    );
  if (next.length === 1)
    return {
      subLines: undefined,
      choiceAttributes: {
        ...result.choiceAttributes,
        ...next[0]!.choiceAttributes,
      },
    };
  return { subLines: next };
}

export function isSubLineSplit(
  result: ImageAnnotationResult,
  index: number,
): boolean {
  return (
    result.subLines?.some(
      (segment, position, subLines) =>
        position < subLines.length - 1 && segment.endIndex === index,
    ) ?? false
  );
}
