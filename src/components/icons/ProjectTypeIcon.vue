<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ type: string }>();

/** 每个类型使用独立图形；24px 网格及统一线宽保证小尺寸下仍能辨认功能。 */
const iconPaths: Record<string, string> = {
  // 图像：图片、叠帧、目标追踪、清洗、雷达和医学切片。
  "image-2d":
    "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l5-5 4 4 3-3 4 4M16 7a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  "image-sequence-2d":
    "M3 15V4a1 1 0 0 1 1-1h11M6 18V7a1 1 0 0 1 1-1h11M10 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM9 18l4-4 3 3 2-2 3 3",
  "video-object-tracking":
    "M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5M8 8h8v8H8ZM10 10l4 2-4 2v-4ZM16 12h5m-2-2 2 2-2 2",
  "image-cleaning":
    "M4 12V5a1 1 0 0 1 1-1h10M6 10l3-3 4 4M15 7l-6 9M8 14l6 4-2 3-7-4 3-3ZM18 3v6M15 6h6M19 13v4M17 15h4",
  sar: "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 3v9l6-6M5 18l2-2M17 17l2 2M8 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  "ct-medical-image":
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM3 12h3M18 12h3M12 3v3M12 18v3M10 12h4M12 10v4",
  // 点云：立体点集、连续立体帧、时间维度与大规模点集。
  "point-cloud-3d":
    "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9M8 10v.1M16 10v.1M8 14v.1M16 14v.1M12 7v.1M12 16v.1",
  "point-cloud-3d-sequence":
    "M3 11V6l6-3 6 3v2M3 6l6 3 6-3M9 9v5M6 14V9l6-3 6 3v5M9 13l6-3 6 3v6l-6 3-6-3v-6ZM9 13l6 3 6-3M15 16v6",
  "point-cloud-4d":
    "M10 3l7 4v4M3 7l7-4M3 7v8l7 4M3 7l7 4 7-4M10 11v8M17 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM17 15v2l2 1",
  "point-cloud-large":
    "M3 8V3h5M16 3h5v5M3 16v5h5M21 16v5h-5M7 7v.1M12 6v.1M17 7v.1M6 12v.1M10 10v.1M14 10v.1M18 12v.1M7 17v.1M10 14v.1M14 14v.1M17 17v.1M12 18v.1",
  "bev-lane-line": "M8 3 4 21M16 3l4 18M12 3v3m0 4v4m0 4v3",
  // 文本：摘要、对话、改写、层级梳理、实体、解析、问答和答案评选。
  "text-summary": "M5 3h10l4 4v14H5V3ZM15 3v4h4M8 10h8M8 13h8M8 16h5",
  "text-multi-turn-dialogue":
    "M4 4h12a1 1 0 0 1 1 1v7H8l-4 3V4ZM8 16v4h8l4 2V10h-1M7 8h7M11 17h5",
  "text-rewrite":
    "M4 5h9M4 9h7M4 13h4M4 17h6M14 12l4-4 3 3-8 8-4 1 1-4 4-4ZM16 10l3 3M16 3h4v3M20 3l-6 6",
  "text-mind-map":
    "M3 9h6v6H3V9ZM15 3h6v4h-6V3ZM15 17h6v4h-6v-4ZM9 12h3M12 5v14M12 5h3M12 19h3M12 12h6",
  "text-entity-recognition":
    "M4 4h16M4 8h8M16 8h4M7 11H4v7h3M17 11h3v7h-3M8 12h8v5H8v-5ZM4 21h10M16 21h4",
  "text-parsing":
    "M4 3h12v5M7 6h6M7 9h6M4 3v10h5M13 13h6M16 13v8M12 21h8M12 18v3M20 18v3M9 13l4-4M9 13l4 4",
  "text-qa-pair":
    "M3 4h11v9H7l-4 3V4ZM9 16v4h8l4 2V11h-4M7 7a2 2 0 0 1 4 0c0 1-2 1-2 2M9 11v.1M13 16h5",
  "text-answer-selection":
    "M4 4h10M4 8h9M4 12h6M4 16h6M4 20h11M16 11l1.5 3 3.5.5-2.5 2.5.5 3.5-3-1.5-3 1.5.5-3.5-2.5-2.5 3.5-.5 1.5-3Z",
  // 大模型：多维表格和评测清单。
  "large-model-image":
    "M4 4h12v12H4V4ZM4 12l4-4 4 4 2-2 2 2M17 8h4v12h-9v-3M8 6v1M18 3v3M16.5 4.5h3",
  "large-model-table":
    "M7 3h14v13H7V3ZM7 7h14M12 3v13M17 3v13M7 11h14M3 7v14h14M3 16h4M12 16v5",
  "large-model-evaluation":
    "M8 4H5v17h14V4h-3M8 3h8v3H8V3ZM8 10l1 1 2-2M13 10h3M8 16l1 1 2-2M13 16h3",
  // 音视频：转录、单轨切分、双声道切分、视频标注和视频片段切分。
  "audio-transcription":
    "M3 10v4M6 7v10M9 9v6M13 4h7v16h-7M15 8h3M15 12h3M15 16h3",
  "audio-segmentation":
    "M3 9v6M6 6v12M9 8v8M15 8v8M18 6v12M21 9v6M12 3v3M12 9v6M12 18v3",
  "audio-dual-channel-segmentation":
    "M3 5v5M6 3v9M9 5v5M15 5v5M18 3v9M21 5v5M3 16v4M6 14v8M9 16v4M15 16v4M18 14v8M21 16v4M12 2v4M12 8v4M12 14v4M12 20v2",
  "video-annotation":
    "M3 5h18v14H3V5ZM3 9h3M3 15h3M18 9h3M18 15h3M8 8h8v8H8V8ZM11 10l3 2-3 2v-4Z",
  "video-segmentation":
    "M3 5h7v14H3V5ZM14 5h7v14h-7V5ZM3 9h3M3 15h3M18 9h3M18 15h3M12 2v4M12 8v8M12 18v4",
  // 具身智能：视频动作、对象和任务语义。
  "embodied-ai":
    "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21a8 8 0 0 1 16 0M3 7h3M18 7h3M5 13h4M15 13h4M8 17h8",
  // 采集：Agent 行为轨迹、拍摄采集与录音采集。
  "agent-tracker":
    "M5 6h8v7H5V6ZM9 3v3M7 9v.1M11 9v.1M3 8v3M15 8v3M5 17h6l4 4h6M17 14l4 3-4 3M11 17h10",
  "image-collection":
    "M3 7h4l2-3h6l2 3h4v13H3V7ZM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM18 2v4M16 4h4",
  "audio-collection":
    "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 10v2a6 6 0 0 0 12 0v-2M12 18v3M9 21h6M3 7v6M21 7v6",
};

// 大模型图像标注复用2D图像图形；仅映射显示，不改变项目类型和提交值。
const path = computed(
  () =>
    iconPaths[props.type === "llm-image-annotation" ? "image-2d" : props.type],
);
</script>

<template>
  <svg
    class="project-type-icon"
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path :d="path" />
  </svg>
</template>
