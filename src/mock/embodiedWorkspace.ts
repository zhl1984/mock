import type { ActionClip, EmbodiedEpisodeMvp } from "@/views/embodied-ai/types";

export const embodiedMvpEpisodes: EmbodiedEpisodeMvp[] = [
  {
    id: "EP-20260908-000020",
    episodeName: "EGO 货架补货 · 商品定位",
    taskName: "第一视角补货商品定位标注",
    taskDescription:
      "以第一视角识别补货篮中的待补货商品、货架陈列区及目标挂钩，为后续抓取和挂放动作建立清晰的操作上下文。",
    duration: 8.986,
    fps: 30,
    resolution: "1920×1080",
    status: "completed",
    completedClips: 6,
    totalClips: 6,
  },
  {
    id: "EP-20260908-000021",
    episodeName: "EGO 货架补货 · 抓取挂放",
    taskName: "第一视角货架商品补货动作标注",
    taskDescription:
      "以第一视角标注操作者从补货篮抓取包装商品，将其移动至指定货架挂钩，并完成对准、挂放与释放的全过程。",
    duration: 8.986,
    fps: 30,
    resolution: "1920×1080",
    status: "annotating",
    completedClips: 3,
    totalClips: 6,
  },
  {
    id: "EP-20260908-000022",
    episodeName: "EGO 货架补货 · 陈列核验",
    taskName: "第一视角商品陈列状态核验",
    taskDescription:
      "在商品完成挂放后，核验包装挂孔与货架挂钩的连接状态、商品朝向及陈列稳定性，确认补货动作完整结束。",
    duration: 8.986,
    fps: 30,
    resolution: "1920×1080",
    status: "pending",
    completedClips: 0,
    totalClips: 6,
  },
];

export const embodiedMvpClips: ActionClip[] = [
  {
    id: "clip-1",
    label: "LocateProduct",
    start: 0,
    end: 1.15,
    status: "completed",
    target: {
      keyframe: 0.68,
      className: "包装商品",
      name: "待补货商品",
      bbox: [0.11, 0.08, 0.4, 0.36],
    },
    reasoning:
      "观察到补货篮内放有多件待补货商品，为确认本次操作对象，操作者巡视篮内物品并锁定上层包装商品。",
  },
  {
    id: "clip-2",
    label: "GraspProduct",
    start: 1.15,
    end: 2.7,
    status: "completed",
    target: {
      keyframe: 1.86,
      className: "包装商品",
      name: "待补货包装商品",
      bbox: [0.2, 0.17, 0.2, 0.38],
    },
    reasoning:
      "目标商品已定位且抓取区域无遮挡，为建立稳定控制，双手从包装两侧合拢并抓住商品。",
  },
  {
    id: "clip-3",
    label: "LiftProduct",
    start: 2.7,
    end: 3.85,
    status: "completed",
    target: {
      keyframe: 3.24,
      className: "包装商品",
      name: "已抓取商品",
      bbox: [0.35, 0.2, 0.19, 0.4],
    },
    reasoning:
      "商品已被稳定抓握，为使其脱离补货篮并避免刮碰周围物品，双手向上提起包装商品。",
  },
  {
    id: "clip-4",
    label: "MoveToShelf",
    start: 3.85,
    end: 5.55,
    status: "incomplete",
    target: {
      keyframe: 4.62,
      className: "货架陈列区",
      name: "目标陈列货位",
      bbox: [0.32, 0.07, 0.3, 0.42],
    },
    reasoning:
      "商品已离开补货篮，为送达目标陈列位置，操作者保持包装朝向并将商品平稳移动至货架挂钩前方。",
  },
  {
    id: "clip-5",
    label: "AlignHook",
    start: 5.55,
    end: 7.15,
    status: "incomplete",
    target: {
      keyframe: 6.36,
      className: "货架挂钩",
      name: "目标陈列挂钩",
      bbox: [0.41, 0.08, 0.14, 0.24],
    },
    reasoning:
      "商品已接近目标货位，为保证包装挂孔与挂钩准确对应，操作者微调包装姿态并完成挂孔对准。",
  },
  {
    id: "clip-6",
    label: "HangProduct",
    start: 7.15,
    end: 8.986,
    status: "incomplete",
    target: {
      keyframe: 8.12,
      className: "包装商品",
      name: "已挂放商品",
      bbox: [0.37, 0.12, 0.2, 0.42],
    },
    reasoning:
      "包装挂孔已套入货架挂钩且商品姿态稳定，为完成补货动作，双手松开商品并确认其保持悬挂状态。",
  },
];

export const actionLabelOptions = [
  "LocateProduct",
  "GraspProduct",
  "LiftProduct",
  "MoveToShelf",
  "AlignHook",
  "HangProduct",
  "Other",
];
export const frequentActionLabels = [
  "LocateProduct",
  "GraspProduct",
  "LiftProduct",
  "MoveToShelf",
  "AlignHook",
  "HangProduct",
];
export const targetClassOptions = [
  "包装商品",
  "补货篮",
  "货架陈列区",
  "货架挂钩",
  "人手",
  "其他",
];
