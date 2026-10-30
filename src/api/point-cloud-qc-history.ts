import type { IQcComment } from "./point-cloud-qc-types";

/** 仅识别两轮内置审核；用户新建的审核不属于受保护的示例。 */
export function isPointCloudQcHistory(comment: IQcComment): boolean {
  return [1, 2].some(
    (round) => comment.reviewId === `${comment.clipId}-review-demo-${round}`,
  );
}

/** 固定样本历史独立于标注种子，清除后重新进入仍显示完全相同的两轮记录。 */
export function createPointCloudQcHistory(clipId: string): IQcComment[] {
  const histories: IQcComment[] = [];
  const rounds = [
    {
      round: 2,
      reviewer: "张三",
      time: "2026-10-28T10:30:00+08:00",
      content: "请核对车辆框体边缘与点云的贴合情况，并检查相邻帧朝向是否一致。",
    },
    {
      round: 1,
      reviewer: "李四",
      time: "2026-10-27T16:20:00+08:00",
      content: "已完成首轮审核，建议复核远距离目标及遮挡区域是否存在漏标。",
    },
  ];
  rounds.forEach(({ round, reviewer, time, content }) => {
    const reviewId = `${clipId}-review-demo-${round}`;
    histories.push({
      id: `${clipId}-qc-history-sample-${round}`,
      clipId,
      scope: "clip",
      content,
      nature: "suggested",
      reviewerName: reviewer,
      createdAt: time,
      reviewId,
    });
  });
  return histories;
}
