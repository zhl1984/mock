import { useMockFileStorage } from "@/test/mock-file-storage";
useMockFileStorage();
import { describe, expect, it } from "vitest";
import { buildOpenVocabularyEpisode } from "./seed-open";
import { buildOpenVocabularyTemplate } from "./template";
import {
  buildProjectStandardExport,
  buildStandardEmbodiedExport,
} from "./export-standard";
import { embodiedEpisodeMock } from "./seed";
import { isEpisodeSnapshot } from "./storage-validation";
import type { EmbodiedVideoSample, WorkbenchTemplate } from "./types";

describe("通用标准具身标注 JSON 导出转换", () => {
  it("正确导出多视角开放词表样本：清洗UI冗余、输出帧号与归一化/像素双框坐标", () => {
    const sample: EmbodiedVideoSample = {
      itemId: "project-sample-1",
      mediaId: "open-aloha-cups",
      url: "media/embodied-annotation/aloha-multiview/cam_high.mp4",
      durationMs: 8000,
      fps: 50,
      width: 640,
      height: 480,
    };
    const episode = buildOpenVocabularyEpisode(
      "多视角开放动作分段标注任务",
      sample,
      0,
    );
    const result = buildStandardEmbodiedExport(
      episode,
      buildOpenVocabularyTemplate(),
      {
        projectId: "PJLOCAL9012",
        taskId: "project-task-1",
        itemId: "project-sample-1",
      },
    );

    expect(result.format).toBe("embodied-annotation-standard-v1");
    expect(result.schema_version).toBe("1.0.0");
    expect(result.episode.mode).toBe("open-vocabulary");
    expect(result.episode.frame_count).toBe(400);
    expect(result.episode.task_outcome).toBe("completed");
    expect(result.episode.streams.map((s) => s.camera_id)).toEqual([
      "CAM_HEAD",
      "CAM_LEFT",
      "CAM_RIGHT",
    ]);

    // 动作片段输出标准字段，不包含中文状态或历史兼容冗余字段
    const seg0 = result.segments[0]!;
    expect(seg0.start_frame).toBe(0);
    expect(seg0.end_frame).toBe(70);
    expect(seg0.start_sec).toBe(0);
    expect(seg0.end_sec).toBe(1.4);
    expect(seg0.actor).toBe("robotic_arm");
    expect(seg0.quality_status).toBe("valid");
    expect(seg0.confirmed).toBe(true);
    expect(seg0.target_track_ids).toEqual(["T01", "T03"]);
    expect("issues" in seg0).toBe(false);
    expect("events" in seg0).toBe(false);

    // 校验多视角 2D 框同时导出 [0, 1] 归一化坐标与 640x480 像素坐标及模板 exportName
    const leftCup = result.tracks.find((t) => t.track_id === "T04")!;
    expect(leftCup.camera_id).toBe("CAM_LEFT");
    expect(leftCup.category_export_name).toBe("interactive_object");
    expect(leftCup.keyframes[0]!.bbox_norm_xywh).toEqual([
      0.34, 0.24, 0.34, 0.44,
    ]);
    expect(leftCup.keyframes[0]!.bbox_norm_xyxy).toEqual([
      0.34, 0.24, 0.68, 0.68,
    ]);
    expect(leftCup.keyframes[0]!.bbox_px_xywh).toEqual([218, 115, 218, 211]);
  });

  it("传统 SOP 样本导出时映射模板标签与枚举属性的 exportName", () => {
    const template: WorkbenchTemplate = {
      editorKind: "embodied",
      name: "零售补货SOP",
      modelMatchingEnabled: false,
      modelLabelMatches: [],
      labels: [
        {
          id: "action-locate",
          scope: "segment",
          displayName: "定位商品",
          exportName: "locate_item",
          color: "#1677ff",
          constraintMode: "standard",
          constraints: {
            length: ["", ""],
            width: ["", ""],
            area: ["", ""],
            points: ["", ""],
          },
          keypointAttributes: [],
          attributes: [
            {
              id: "method",
              displayName: "方法",
              exportName: "locate_method",
              type: "enum",
              unit: "",
              readonly: false,
              required: false,
              optionsMultiple: false,
              children: [
                {
                  id: "opt-1",
                  displayName: "视觉",
                  exportName: "visual_scan",
                  value: "visual",
                  description: "",
                  isDefault: true,
                },
              ],
            },
          ],
        },
      ],
      globalLabels: [],
    };
    const episode = structuredClone(embodiedEpisodeMock);
    episode.actions[0]!.labelId = "action-locate";
    episode.actions[0]!.attributes = { method: "visual" };

    const exported = buildStandardEmbodiedExport(episode, template);
    expect(exported.episode.mode).toBe("sop");
    expect(exported.segments[0]!.attributes).toEqual({
      locate_method: "visual_scan",
    });
  });

  it("按项目汇总导出 PJLOCAL9012 全部具身标注任务的标准 JSON", async () => {
    const projectExport = await buildProjectStandardExport(
      "PJLOCAL9012",
      "具身智能多视角开放标注",
    );
    expect(projectExport.format).toBe(
      "embodied-annotation-project-standard-v1",
    );
    expect(projectExport.project.project_code).toBe("PJLOCAL9012");
    expect(projectExport.project.task_count).toBe(3);
    expect(projectExport.project.episode_count).toBe(9);
    expect(projectExport.tasks[0]!.episodes[0]!.format).toBe(
      "embodied-annotation-standard-v1",
    );
  });

  it("自定义属性通过存储校验并合并导出至片段、轨迹与整段标准扩展槽位", () => {
    const sample: EmbodiedVideoSample = {
      itemId: "project-sample-1",
      mediaId: "open-aloha-cups",
      url: "media/embodied-annotation/aloha-multiview/cam_high.mp4",
      durationMs: 8000,
      fps: 50,
      width: 640,
      height: 480,
    };
    const episode = buildOpenVocabularyEpisode("自定义扩展属性", sample, 0);
    episode.customAttributes = {
      光照条件: "室内柔和光源",
      "": "空白键应被忽略",
      空值字段: "   ",
    };
    episode.actions[0]!.customAttributes = {
      力度: "轻柔",
      接触状态: "稳固接触",
    };
    episode.targets[0]!.customAttributes = {
      材质: "塑料",
      抓取部位: "杯身中部",
    };

    expect(isEpisodeSnapshot({ episode, savedAt: null })).toBe(true);

    const exported = buildStandardEmbodiedExport(
      episode,
      buildOpenVocabularyTemplate(),
    );
    expect(exported.episode.global_annotations).toEqual({
      custom_attributes: { 光照条件: "室内柔和光源" },
    });
    expect(exported.segments[0]!.attributes).toEqual({
      力度: "轻柔",
      接触状态: "稳固接触",
    });
    expect(exported.tracks[0]!.attributes).toEqual({
      材质: "塑料",
      抓取部位: "杯身中部",
    });
  });
});
