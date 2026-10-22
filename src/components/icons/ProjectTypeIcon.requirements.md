# 项目及模版类型图标（DmProjectTypeIcon）

## 功能目标

项目类型选择器（`DmProjectTypeSelector`）等类型选择场景复用的一套按功能区分的 SVG 图标：六类共 28 项，每个类型编码对应独立图形，与 UI 设计稿的卡片图标一一对应。

## 字段与展示

- Props：`type` 为图标键（kebab-case），共覆盖六类 28 项；每项图形独立，使用 24px 画布、圆角端点及统一线宽。项目类型场景由调用方把设计器编码（`designerCode`）映射为图标键（映射表见选择器组件），本组件不感知后端编码。
- 键名清单（kebab-case）：
  - 图像：`image-2d`、`image-sequence-2d`、`video-object-tracking`、`image-cleaning`、`sar`、`ct-medical-image`
  - 点云：`point-cloud-3d`、`point-cloud-3d-sequence`、`point-cloud-4d`、`point-cloud-large`
  - 文本：`text-summary`、`text-multi-turn-dialogue`、`text-rewrite`、`text-mind-map`、`text-entity-recognition`、`text-parsing`、`text-qa-pair`、`text-answer-selection`
  - 大模型：`large-model-table`、`large-model-evaluation`
  - 音视频：`audio-transcription`、`audio-segmentation`、`audio-dual-channel-segmentation`、`video-annotation`、`video-segmentation`
  - 数据采集：`agent-tracker`、`image-collection`、`audio-collection`
- 前景继承 `currentColor`，由调用方提供浅蓝底块及选中、悬停颜色；尺寸默认 24px，调用方可用 CSS 覆盖。

## 交互与状态

- 图标只用于辅助识别，隐藏于无障碍树（`aria-hidden`），不引入点击、选择、加载或远端接口。
- `type` 未收录时不渲染可见图形；调用方应自行处理兜底（选择器对未收录编码回退通用图标）。

## 验收标准

- 六类共 28 项均显示对应 SVG，图形清晰且无缺失；选中或悬停时前景随 `currentColor` 变色。
- 项目类型选择器各卡片图标与设计稿一一对应。
