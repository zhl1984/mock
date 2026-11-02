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
      objectContents: [
        "车头部分超出标注框，请调整框体长度，使前后边缘贴合车辆点云。",
        "相邻帧中车辆朝向变化不连续，请核对车头方向并修正框体旋转角度。",
      ],
    },
    {
      round: 1,
      reviewer: "李四",
      time: "2026-10-27T16:20:00+08:00",
      content: "已完成首轮审核，建议复核远距离目标及遮挡区域是否存在漏标。",
      objectContents: [
        "框体底部低于车辆点云，请调整中心高度，避免将地面点纳入标注范围。",
        "框体宽度偏大，包含相邻目标点云，请收紧两侧边界并核对车辆轮廓。",
      ],
    },
  ];
  rounds.forEach(({ round, reviewer, time, content, objectContents }) => {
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
    // 固定历史不依赖当前标注种子，清空后仍保留对象名称和原审核意见。
    objectContents.forEach((objectContent, index) => {
      histories.push({
        id: `${clipId}-qc-history-object-${round}-${index + 1}`,
        clipId,
        scope: "object",
        frameNo: 1,
        trackId: index === 0 ? "track-car-a" : "track-car-b",
        classLabel: "小轿车",
        trackName: `小轿车${index + 1}`,
        content: objectContent,
        nature: "required",
        reviewerName: reviewer,
        createdAt: time,
        reviewId,
      });
    });
  });
  return histories;
}
