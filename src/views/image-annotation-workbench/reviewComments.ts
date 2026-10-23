import utils from "@/utils";
import type { ImageAnnotationComment } from "./types";

/** 审核卡片仅保存展示投影，不改写原始批注或审核元数据。 */
export interface ReviewCommentCard {
  id: string;
  createdAt?: string;
  createdAtDisplay: string;
  reviewer: string;
  comments: ImageAnnotationComment[];
}

/** 按审核 ID 归组；旧版无元数据记录单独归入历史卡片，不推测日期或审核人。 */
export function groupReviewComments(
  comments: ImageAnnotationComment[],
): ReviewCommentCard[] {
  const cards = new Map<string, ReviewCommentCard>();
  for (const comment of comments) {
    const review = comment.review;
    const id = review?.id ?? "legacy-review";
    let card = cards.get(id);
    // 首条批注确定卡片头部，同批次的其他对象共享日期和审核人。
    if (!card) {
      card = {
        id,
        createdAt: review?.createdAt,
        createdAtDisplay: review ? utils.formatDateTime(review.createdAt) : "",
        reviewer: review?.reviewer ?? "",
        comments: [],
      };
      cards.set(id, card);
    }
    card.comments.push(comment);
  }
  // 按真实审核时间倒序；同秒审核按新批次优先，未知历史日期放在末尾。
  return [...cards.values()].reverse().sort((left, right) => {
    const leftTime = left.createdAt ? Date.parse(left.createdAt) : -Infinity;
    const rightTime = right.createdAt ? Date.parse(right.createdAt) : -Infinity;
    if (leftTime === rightTime) return 0;
    return rightTime > leftTime ? 1 : -1;
  });
}

/** 卡片头部命中展示全部对象，正文命中只保留匹配对象，不返回空卡片。 */
export function filterReviewComments(
  cards: ReviewCommentCard[],
  keyword: string,
): ReviewCommentCard[] {
  const query = keyword.trim().toLowerCase();
  if (!query) return cards;
  return cards.flatMap((card) => {
    const header = `${card.createdAtDisplay} ${card.reviewer}`.toLowerCase();
    if (header.includes(query)) return [card];
    const comments = card.comments.filter((comment) =>
      `${comment.labelName} ${comment.reason}`.toLowerCase().includes(query),
    );
    return comments.length ? [{ ...card, comments }] : [];
  });
}
