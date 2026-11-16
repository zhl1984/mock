import type { PublishedResult } from "./types";
import { polygonArea, sampleIsValid } from "./geometry";

export interface ExportPackage {
  format: string;
  references: {
    sampleId: string;
    uri: string;
    videoId: string;
    clipId: string;
    time: number;
  }[];
  warnings: string[];
  payload: unknown;
}
/**
 * 仅输出固定发布版本与稳定素材引用，不复制图片、帧或视频本体。
 * @param result 已发布组合结果快照，包含发布时固定的修订与审核事实。
 * @param format native保留完整结果，coco/yolo仅表达可转换空间子集。
 * @returns JSON设计包，素材本体需由引用清单对应的外部位置获取。
 * 标准子集中的坐标使用固定1000×600设计画布，不冒充真实素材尺寸。
 * 点、骨骼、语义和轨迹不会混入检测/分割记录，仍保留在原生结果中。
 */
export function createExport(
  result: PublishedResult,
  format: "native" | "coco" | "yolo",
): ExportPackage {
  // 发布入口之外也拒绝损坏结果，不导出非法类别或几何并伪装为标准文件。
  if (
    !result.samples.length ||
    !result.samples.every((sample) => sampleIsValid(sample, result.config))
  )
    throw new Error("invalidResult");
  const references = result.samples.map((sample) => ({
    sampleId: sample.id,
    uri: sample.image,
    videoId: sample.videoId,
    clipId: sample.clipId,
    time: sample.time,
  }));
  // 原生包深拷贝已发布事实，后续会话操作不会污染导出内容。
  if (format === "native")
    return {
      format,
      references,
      warnings: [],
      payload: structuredClone(result),
    };
  // 类别编号由本次固定配置生成，不能依赖其他版本的类别顺序。
  const categories = result.config.categories.map((category, index) => ({
    id: index + 1,
    name: category.name,
  }));
  // 此设计转换仅支持框和多边形，关键点/骨骼、语义和轨迹完整保留在原生包。
  const records = result.samples.flatMap((sample, imageIndex) =>
    sample.objects
      .filter(
        (object) => object.tool === "rectangle" || object.tool === "polygon",
      )
      .map((object, index) => {
        // 外接框用于bbox；多边形area必须单独按边界顶点计算。
        const xs = object.points.map((point) => point[0]);
        const ys = object.points.map((point) => point[1]);
        const x = Math.min(...xs),
          y = Math.min(...ys),
          width = Math.max(...xs) - x,
          height = Math.max(...ys) - y;
        const category =
          categories.find((item) => item.name === object.category)?.id ?? 0;
        return format === "coco"
          ? {
              id: imageIndex * 1000 + index + 1,
              image_id: imageIndex + 1,
              category_id: category,
              bbox: [x, y, width, height],
              segmentation:
                object.tool === "polygon" ? [object.points.flat()] : [],
              area:
                object.tool === "polygon"
                  ? polygonArea(object.points)
                  : width * height,
              iscrowd: 0,
            }
          : {
              sampleId: sample.id,
              category: category - 1,
              label:
                object.tool === "polygon"
                  ? `${category - 1} ${object.points.flatMap(([px, py]) => [px / 1000, py / 600]).join(" ")}`
                  : `${category - 1} ${(x + width / 2) / 1000} ${(y + height / 2) / 600} ${width / 1000} ${height / 600}`,
            };
      }),
  );
  return {
    format,
    references,
    warnings: ["spatialSubsetOnly", "noMediaIncluded"],
    payload:
      format === "coco"
        ? {
            images: result.samples.map((sample, index) => ({
              id: index + 1,
              file_name: sample.image,
              width: 1000,
              height: 600,
              sample_id: sample.id,
            })),
            annotations: records,
            categories,
          }
        : { labels: records, categories },
  };
}
