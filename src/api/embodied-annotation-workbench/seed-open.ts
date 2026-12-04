import { DEFAULT_OPEN_OBJECT_LEXICON } from "./ai-segmentation";
import type {
  ActionSegment,
  EmbodiedCameraView,
  EmbodiedEpisode,
  EmbodiedVideoSample,
  GripperSamplePoint,
  TargetObject,
} from "./types";
import { OPEN_EFFECTOR_LABEL_ID, OPEN_OBJECT_LABEL_ID } from "./template";

/** 真实 ALOHA episode_000000 采集的 40 帧节点原始夹爪遥测（时间戳ms, left_gripper, right_gripper）。 */
const ALOHA_EP0_RAW_GRIPPER: ReadonlyArray<[number, number, number]> = [
  [0, -0.049, -0.021],
  [200, -0.101, -0.106],
  [400, -0.101, -0.106],
  [600, -0.101, -0.106],
  [800, -0.101, -0.106],
  [1000, -0.101, -0.106],
  [1200, -0.101, -0.106],
  [1400, -0.003, -0.106],
  [1600, 0.503, -0.106],
  [1800, 0.475, -0.106],
  [2000, 0.475, -0.106],
  [2200, 0.475, -0.106],
  [2400, 0.475, -0.106],
  [2600, 0.475, -0.106],
  [2800, 0.475, -0.106],
  [3000, 0.475, -0.106],
  [3200, 0.474, -0.106],
  [3400, 0.47, -0.106],
  [3600, 0.456, -0.106],
  [3800, 0.449, -0.106],
  [4000, 0.449, -0.106],
  [4200, 0.449, -0.106],
  [4400, 0.394, -0.106],
  [4600, 0.271, -0.106],
  [4800, 0.25, -0.106],
  [5000, 0.25, -0.106],
  [5200, 0.25, -0.106],
  [5400, 0.25, -0.06],
  [5600, 0.25, 0.175],
  [5800, 0.25, 0.45],
  [6000, 0.25, 0.474],
  [6200, 0.25, 0.475],
  [6400, 0.25, 0.475],
  [6600, 0.25, 0.475],
  [6800, 0.25, 0.475],
  [7000, 0.237, 0.476],
  [7200, 0.238, 0.476],
  [7400, 0.237, 0.477],
  [7600, 0.237, 0.477],
  [7800, 0.237, 0.479],
];

/** 构造开放模式标配关键帧，坐标采用相对视频有效画面百分比。 */
function keyframe(
  frame: number,
  timeMs: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  return {
    frame,
    timeMs,
    box: { x, y, width, height },
    visible: true,
  };
}

/** 构造 ALOHA 真实多视角三相机独立视频源（头部全局 + 左腕相机 + 右腕相机）。 */
export function buildMultiviewCameras(
  headUrl = "media/embodied-annotation/aloha-multiview/cam_high.mp4",
): EmbodiedCameraView[] {
  return [
    {
      id: "CAM_HEAD",
      label: "头部主视角 (CAM_HEAD)",
      role: "head",
      url: headUrl,
      viewportCrop: "full",
    },
    {
      id: "CAM_LEFT",
      label: "左腕相机 (CAM_LEFT)",
      role: "left_wrist",
      url: "media/embodied-annotation/aloha-multiview/cam_left_wrist.mp4",
      viewportCrop: "full",
    },
    {
      id: "CAM_RIGHT",
      label: "右腕相机 (CAM_RIGHT)",
      role: "right_wrist",
      url: "media/embodied-annotation/aloha-multiview/cam_right_wrist.mp4",
      viewportCrop: "full",
    },
  ];
}

/**
 * 将真实 ALOHA 遥测值归一化到 [0, 1]，并与当前样本时长按比例对齐。
 * 保留真实左右夹爪的非均匀运动突变，供夹爪波形显示与 AI 拐点切分使用。
 */
export function buildTeleopGripperSeries(
  durationMs: number,
): GripperSamplePoint[] {
  const clamp01 = (raw: number) =>
    Math.max(0, Math.min(1, Number(((raw + 0.12) / 0.65).toFixed(3))));
  const scale = durationMs / 8000;
  const points = ALOHA_EP0_RAW_GRIPPER.map(([ts, left, right]) => ({
    timeMs: Math.round(ts * scale),
    left: clamp01(left),
    right: clamp01(right),
  }));
  const tail = points[points.length - 1]!;
  if (tail.timeMs < durationMs) {
    points.push({
      timeMs: Math.round(durationMs),
      left: tail.left,
      right: tail.right,
    });
  }
  return points;
}

/** 为开放词表多视角/单视角样本构建演示快照与标配手/物 2D 框。 */
export function buildOpenVocabularyEpisode(
  taskName: string,
  sample: EmbodiedVideoSample,
  sampleIndex: number,
): EmbodiedEpisode {
  const baseVideo = {
    mediaId: sample.mediaId,
    url: sample.url,
    width: sample.width,
    height: sample.height,
    thumbnailAtlas: sample.thumbnailAtlas,
  };
  const episodeId = `EP-20261202-OPEN${String(sampleIndex + 1).padStart(2, "0")}`;

  // 样本 1：ALOHA 双臂真实三视角同步 + 真实 40 点夹爪曲线 + 非均等切分（保留 4.4s-5.6s 空白间隙供 AI/吸附体验）
  if (sample.mediaId === "open-aloha-cups") {
    const targets: TargetObject[] = [
      {
        id: "aloha-effector-l",
        trackId: "T01",
        labelId: OPEN_EFFECTOR_LABEL_ID,
        roleKind: "effector",
        category: "手部 / 末端执行器",
        name: "左腕夹爪",
        cameraId: "CAM_HEAD",
        state: "搬运中",
        occlusion: 4,
        truncated: false,
        keyframes: [
          keyframe(45, 900, 26, 48, 17, 22),
          keyframe(110, 2200, 34, 46, 18, 22),
          keyframe(240, 4800, 38, 44, 17, 22),
        ],
      },
      {
        id: "aloha-effector-r",
        trackId: "T02",
        labelId: OPEN_EFFECTOR_LABEL_ID,
        roleKind: "effector",
        category: "手部 / 末端执行器",
        name: "右腕夹爪",
        cameraId: "CAM_HEAD",
        state: "搬运中",
        occlusion: 5,
        truncated: false,
        keyframes: [
          keyframe(275, 5500, 56, 42, 18, 24),
          keyframe(335, 6700, 52, 34, 18, 25),
        ],
      },
      {
        id: "aloha-object-cup",
        trackId: "T03",
        labelId: OPEN_OBJECT_LABEL_ID,
        roleKind: "object",
        category: "交互物体",
        name: "带盖塑料杯",
        cameraId: "CAM_HEAD",
        state: "被抓取",
        occlusion: 8,
        truncated: false,
        keyframes: [
          keyframe(110, 2200, 41, 46, 16, 26),
          keyframe(240, 4800, 41, 45, 16, 26),
          keyframe(335, 6700, 42, 40, 17, 29),
        ],
      },
      {
        id: "aloha-leftcam-cup",
        trackId: "T04",
        labelId: OPEN_OBJECT_LABEL_ID,
        roleKind: "object",
        category: "交互物体",
        name: "带盖塑料杯（左腕）",
        cameraId: "CAM_LEFT",
        state: "被抓取",
        occlusion: 4,
        truncated: false,
        keyframes: [
          keyframe(110, 2200, 34, 24, 34, 44),
          keyframe(240, 4800, 32, 22, 36, 46),
        ],
      },
      {
        id: "aloha-rightcam-lid",
        trackId: "T05",
        labelId: OPEN_OBJECT_LABEL_ID,
        roleKind: "object",
        category: "交互物体",
        name: "白色杯盖（右腕）",
        cameraId: "CAM_RIGHT",
        state: "被抓取",
        occlusion: 3,
        truncated: false,
        keyframes: [
          keyframe(275, 5500, 35, 16, 30, 36),
          keyframe(335, 6700, 36, 14, 28, 34),
        ],
      },
    ];
    const actions: ActionSegment[] = [
      {
        id: "aloha-a01",
        code: "A01",
        label: "接近",
        verb: "接近",
        actor: "机械臂",
        phase: "接近",
        startMs: 0,
        endMs: 1400,
        result: "成功",
        description:
          "左臂末端由桌面外侧向白色带盖塑料杯移动就位，双夹爪闭合待张。",
        narration:
          "左臂末端由桌面外侧向白色带盖塑料杯移动就位，双夹爪闭合待张。",
        observableFact: "",
        qualityStatus: "valid",
        source: "manual",
        targetIds: ["aloha-effector-l", "aloha-object-cup"],
        events: [],
        status: "已完成",
        issues: [],
      },
      {
        id: "aloha-a02",
        code: "A02",
        label: "抓取",
        verb: "抓取",
        actor: "左手",
        phase: "抓取",
        startMs: 1400,
        endMs: 4400,
        result: "成功",
        description:
          "AI 预切（夹爪拐点 @1.40s）：左腕夹爪张开环抱杯身中部并稳固收紧扶定。",
        narration:
          "AI 预切（夹爪拐点 @1.40s）：左腕夹爪张开环抱杯身中部并稳固收紧扶定。",
        observableFact: "",
        qualityStatus: "valid",
        source: "ai",
        targetIds: [
          "aloha-effector-l",
          "aloha-object-cup",
          "aloha-leftcam-cup",
        ],
        events: [],
        status: "待标注",
        issues: [],
      },
      {
        id: "aloha-a03",
        code: "A03",
        label: "打开",
        verb: "打开",
        actor: "双手",
        phase: "释放",
        startMs: 5600,
        endMs: sample.durationMs,
        result: "成功",
        description:
          "左臂持续扶稳杯体，右腕夹爪张开抠住塑料杯盖边缘并向上掀开完成开启。",
        narration:
          "左臂持续扶稳杯体，右腕夹爪张开抠住塑料杯盖边缘并向上掀开完成开启。",
        observableFact: "",
        qualityStatus: "valid",
        source: "manual",
        targetIds: [
          "aloha-effector-r",
          "aloha-object-cup",
          "aloha-rightcam-lid",
        ],
        events: [],
        status: "已完成",
        issues: [],
      },
    ];
    return {
      id: episodeId,
      embodiedMode: "open-vocabulary",
      taskName,
      taskDescription:
        "ALOHA 双臂遥操作开杯盖（三视角真实同步视频）：左手扶稳杯体、右手掀开杯盖，4.40s–5.60s 留有未覆盖空白间隙便于体验 AI 智能预切分与吸附对齐。",
      environment: "ALOHA 双臂遥操作工作台 · 头部/左腕/右腕三相机",
      episodeRating: "A",
      taskOutcome: "已完成",
      scene: "具身智能",
      source: "第一视角 RGB 视频",
      durationMs: sample.durationMs,
      fps: sample.fps,
      resolution: `${sample.width}×${sample.height}`,
      annotator: "林玥",
      version: "v2.0.0",
      video: baseVideo,
      cameras: buildMultiviewCameras(sample.url),
      gripperSeries: buildTeleopGripperSeries(sample.durationMs),
      objectLexicon: [
        "左腕夹爪",
        "右腕夹爪",
        "带盖塑料杯",
        "白色杯盖",
        ...DEFAULT_OPEN_OBJECT_LEXICON,
      ],
      actions,
      targets,
      media: [
        { key: "rgb", label: "多视角 RGB", type: "video" },
        { key: "joint-state", label: "夹爪状态", type: "status" },
      ],
      saveState: "本地离线编辑",
      qualityState: "未提交",
      taskNote:
        "数据源自 LeRobot ALOHA aloha_static_cups_open episode_000000 真实多视角采集与关节夹爪遥测。",
      globalAttributes: {},
    };
  }

  // 样本 2：ALOHA 三视角空白待切分样本，直接验证点击 AI 智能预切分依据真实夹爪拐点输出不均等片段
  if (sample.mediaId === "open-aloha-blank") {
    return {
      id: episodeId,
      embodiedMode: "open-vocabulary",
      taskName,
      taskDescription:
        "ALOHA 双臂开杯盖空白待切分样本：点击底部「AI 智能预切分」体验依据夹爪波形突发拐点的真实异步推理与非均等分段结果。",
      environment: "ALOHA 双臂遥操作工作台 · 头部/左腕/右腕三相机",
      scene: "具身智能",
      source: "第一视角 RGB 视频",
      durationMs: sample.durationMs,
      fps: sample.fps,
      resolution: `${sample.width}×${sample.height}`,
      annotator: "林玥",
      version: "v2.0.0",
      video: baseVideo,
      cameras: buildMultiviewCameras(sample.url),
      gripperSeries: buildTeleopGripperSeries(sample.durationMs),
      objectLexicon: [
        "左腕夹爪",
        "右腕夹爪",
        "带盖塑料杯",
        "白色杯盖",
        ...DEFAULT_OPEN_OBJECT_LEXICON,
      ],
      actions: [],
      targets: [],
      media: [
        { key: "rgb", label: "多视角 RGB", type: "video" },
        { key: "joint-state", label: "夹爪状态", type: "status" },
      ],
      saveState: "本地离线编辑",
      qualityState: "未提交",
      taskNote: "",
      globalAttributes: {},
    };
  }

  // 样本 3：Ego4D 第一视角单视角样本（仍共用开放词表多视角架构，右侧可见相机通道状态）
  const egoTargets: TargetObject[] = [
    {
      id: "ego-effector-hand",
      trackId: "T01",
      labelId: OPEN_EFFECTOR_LABEL_ID,
      roleKind: "effector",
      category: "手部 / 末端执行器",
      name: "右手",
      state: "搬运中",
      occlusion: 8,
      truncated: false,
      keyframes: [
        keyframe(18, 600, 42, 48, 17, 25),
        keyframe(96, 3200, 46, 30, 16, 26),
      ],
    },
    {
      id: "ego-object-pkg",
      trackId: "T02",
      labelId: OPEN_OBJECT_LABEL_ID,
      roleKind: "object",
      category: "交互物体",
      name: "黄色牙刷包装盒",
      state: "被抓取",
      occlusion: 15,
      truncated: false,
      keyframes: [
        keyframe(24, 800, 34, 23, 15, 30),
        keyframe(105, 3500, 48, 28, 14, 28),
        keyframe(165, 5500, 68, 30, 13, 27),
      ],
    },
  ];
  const egoActions: ActionSegment[] = [
    {
      id: "open-ego-01",
      code: "A01",
      label: "接近",
      verb: "接近",
      actor: "右手",
      phase: "接近",
      startMs: 0,
      endMs: 1450,
      result: "成功",
      description: "右手伸向金属货篮中央的黄色牙刷包装盒并准备捏取。",
      narration: "右手伸向金属货篮中央的黄色牙刷包装盒并准备捏取。",
      observableFact: "",
      qualityStatus: "valid",
      source: "manual",
      targetIds: ["ego-effector-hand", "ego-object-pkg"],
      events: [],
      status: "已完成",
      issues: [],
    },
    {
      id: "open-ego-02",
      code: "A02",
      label: "抓取",
      verb: "抓取",
      actor: "双手",
      phase: "抓取",
      startMs: 2350,
      endMs: 4650,
      result: "成功",
      description:
        "AI 预切（视觉运动拐点 @2.35s）：双手协同抓取并提拉黄色牙刷包装盒。",
      narration:
        "AI 预切（视觉运动拐点 @2.35s）：双手协同抓取并提拉黄色牙刷包装盒。",
      observableFact: "",
      qualityStatus: "valid",
      source: "ai",
      targetIds: ["ego-effector-hand", "ego-object-pkg"],
      events: [],
      status: "待标注",
      issues: [],
    },
    {
      id: "open-ego-03",
      code: "A03",
      label: "移动",
      verb: "移动",
      actor: "右手",
      phase: "搬运",
      startMs: 4650,
      endMs: 6400,
      result: "成功",
      description: "右手拎起包装盒向右上方货架挂钩区域平移。",
      narration: "右手拎起包装盒向右上方货架挂钩区域平移。",
      observableFact: "",
      qualityStatus: "valid",
      source: "manual",
      targetIds: ["ego-object-pkg"],
      events: [],
      status: "已完成",
      issues: [],
    },
    {
      id: "open-ego-04",
      code: "A04",
      label: "放置",
      verb: "放置",
      actor: "右手",
      phase: "放置",
      startMs: 7500,
      endMs: sample.durationMs,
      result: "成功",
      description: "对准挂钩孔位将包装盒挂稳并收回手部。",
      narration: "对准挂钩孔位将包装盒挂稳并收回手部。",
      observableFact: "",
      qualityStatus: "valid",
      source: "manual",
      targetIds: [],
      events: [],
      status: "待标注",
      issues: [],
    },
  ];
  return {
    id: episodeId,
    embodiedMode: "open-vocabulary",
    taskName,
    taskDescription:
      "Ego4D 第一视角零售货架单视角样例：共用统一多视角工作台，右侧展示多视角通道状态并支持手/物 2D 框与视觉差分预切分。",
    environment: "便利店货架区（头戴第一视角单相机）",
    episodeRating: "A",
    taskOutcome: "已完成",
    scene: "具身智能",
    source: "第一视角 RGB 视频",
    durationMs: sample.durationMs,
    fps: sample.fps,
    resolution: `${sample.width}×${sample.height}`,
    annotator: "林玥",
    version: "v2.0.0",
    video: baseVideo,
    cameras: [
      {
        id: "CAM_HEAD",
        label: "头部主视角 (Ego RGB)",
        role: "head",
        url: sample.url,
        viewportCrop: "full",
      },
    ],
    objectLexicon: [...DEFAULT_OPEN_OBJECT_LEXICON],
    actions: egoActions,
    targets: egoTargets,
    media: [{ key: "rgb", label: "RGB 相机", type: "video" }],
    saveState: "本地离线编辑",
    qualityState: "未提交",
    taskNote: "单视角下可在画布右上角展开查看相机通道槽位（1/3 已接入）。",
    globalAttributes: {},
  };
}
