import seed from "../../../mock/data/multimodal-annotation-design-v1.json";
import { isDesignState } from "./validation";
import type { DesignState } from "./types";

/**
 * 测试只复用固定素材模板，配置与运行进度均独立于可写的浏览器演示文件。
 * 本地mock文件会被开发预览保存，因此不能把其中的当前配置当成测试初始条件。
 * 每次调用返回深拷贝，字段映射、审核和失败注入互不影响。
 */
export function createInitialState(): DesignState {
  const state: unknown = structuredClone(seed);
  if (!isDesignState(state)) throw new Error("Invalid seed fixture");
  return {
    ...state,
    revision: 0,
    configVersion: 1,
    trial: null,
    batches: [],
    published: [],
    history: [],
    // 历史浏览器发布版本不属于固定测试来源；专用测试自行构造来源。
    sources: state.sources.filter((source) =>
      ["traditional-v1", "multimodal-v1", "unaligned", "pending"].includes(
        source.id,
      ),
    ),
    // 配置使用确定的业务值，浏览器保存的草稿不改变测试输入类型或规范。
    // 素材仍来自种子深拷贝，单项测试可显式构造坏几何与历史来源。
    config: {
      projectName: "道路场景多模态标注",
      datasetId: "image-demo",
      inputMode: "image",
      batchSize: 100,
      frameInterval: 1,
      clipDuration: 10,
      modelId: "multimodal-full",
      prompt: "道路标注设计模拟",
      outputFormat: "structured",
      fields: [
        {
          id: "weather",
          name: "天气",
          type: "enum",
          required: true,
          options: "晴天,阴天,雨天",
        },
        {
          id: "risk",
          name: "道路风险",
          type: "text",
          required: true,
          options: "",
        },
      ],
      categories: [
        { id: "vehicle", name: "车辆", attributes: "车型,遮挡" },
        { id: "road", name: "道路", attributes: "路况" },
        { id: "point", name: "关键点", attributes: "可见性" },
        { id: "person", name: "行人", attributes: "姿态" },
      ],
      tools: ["rectangle", "polygon", "point", "skeleton"],
      skeletonPoints: "头部,颈部,左手,右手,髋部,左脚,右脚",
      skeletonEdges: "0-1,1-2,1-3,1-4,4-5,4-6",
      inheritSourceId: "",
      referenceSourceId: "",
      mappings: [],
      reviewLevels: 2,
      owner: "项目负责人",
      annotator: "返修标注员",
      reviewers: ["一级审核员", "二级审核员"],
    },
  };
}
