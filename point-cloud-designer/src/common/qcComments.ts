import type {
    IQcComment,
    IQcCommentTarget,
    QcCommentNature,
} from '../../../src/api/point-cloud-qc-types';
export type {
    IQcComment,
    IQcCommentTarget,
    IQcObjectTarget,
    IQcClipTarget,
    QcCommentNature,
    QcCommentScope,
} from '../../../src/api/point-cloud-qc-types';
import { getActiveClipId, getActiveDatasetKey } from './demoStore';
import type { DemoDatasetKey } from './datasetSelect';

const QC_PREFIX = 'car-demo-qc-comments-v1';

/** Fixed mock QC reviewer for demo. */
export const QC_REVIEWER_NAME = '张三';

export const QC_COMMENT_NATURE_DEFAULT: QcCommentNature = 'required';

export const QC_COMMENT_NATURE_OPTIONS: ReadonlyArray<{
    value: QcCommentNature;
    label: string;
}> = [
    { value: 'required', label: '必须修改' },
    { value: 'suggested', label: '建议修改' },
];

export function resolveQcCommentNature(nature?: QcCommentNature | null): QcCommentNature {
    return nature === 'suggested' ? 'suggested' : QC_COMMENT_NATURE_DEFAULT;
}

export function formatQcNatureLabel(nature?: QcCommentNature | null): string {
    const key = resolveQcCommentNature(nature);
    return QC_COMMENT_NATURE_OPTIONS.find((o) => o.value === key)?.label || '必须修改';
}

/** 对象批注按帧及轨迹匹配，避免同轨迹跨帧或跨样本覆盖。 */
export function sameQcTarget(comment: IQcComment, target: IQcCommentTarget): boolean {
    if (comment.clipId !== target.clipId || comment.scope !== target.scope) return false;
    if (target.scope === 'clip') return true;
    return (
        comment.frameId === target.frameId &&
        (target.trackId
            ? comment.trackId === target.trackId
            : !!target.objectId && comment.objectId === target.objectId)
    );
}

/** 同轮同目标只更新原批注；上一轮意见和其他帧的批注保持独立。 */
export function upsertQcComment(comments: IQcComment[], comment: IQcComment): IQcComment[] {
    const prior = comments.find(
        (item) => item.reviewId === comment.reviewId && sameQcTarget(item, comment),
    );
    const next = prior ? { ...comment, id: prior.id, createdAt: prior.createdAt } : comment;
    return [next, ...comments.filter((item) => item.id !== prior?.id)];
}

export function qcCommentsStorageKey(
    dataset: DemoDatasetKey | string = getActiveDatasetKey(),
    clipId: string = getActiveClipId(),
): string {
    const ds = dataset || 'trial';
    const clip = clipId || 'unknown-clip';
    return `${QC_PREFIX}:${ds}:${clip}`;
}

function readList(key: string): IQcComment[] {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function loadQcComments(
    dataset: DemoDatasetKey | string = getActiveDatasetKey(),
    clipId: string = getActiveClipId(),
): IQcComment[] {
    if (!clipId) return [];
    return readList(qcCommentsStorageKey(dataset, clipId)).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

export function hasQcComments(
    dataset: DemoDatasetKey | string = getActiveDatasetKey(),
    clipId: string = getActiveClipId(),
): boolean {
    return loadQcComments(dataset, clipId).length > 0;
}

/** 构造批注数据；持久化统一交给业务 API，不在此处写浏览器存储。 */
export function createQcComment(
    target: IQcCommentTarget,
    content: string,
    opts?: {
        dataset?: DemoDatasetKey | string;
        reviewerName?: string;
        nature?: QcCommentNature;
        reviewId?: string;
    },
): IQcComment {
    const clipId = target.clipId || getActiveClipId();
    const comment: IQcComment = {
        id: `qc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        scope: target.scope,
        clipId,
        content: content.trim(),
        nature: resolveQcCommentNature(opts?.nature),
        reviewerName: opts?.reviewerName || QC_REVIEWER_NAME,
        createdAt: new Date().toISOString(),
        reviewId: opts?.reviewId,
        ...(target.scope === 'object'
            ? {
                  frameId: target.frameId,
                  frameNo: target.frameNo,
                  trackId: target.trackId,
                  objectId: target.objectId,
                  classLabel: target.classLabel,
                  trackName: target.trackName,
              }
            : {}),
    };
    return comment;
}

export function formatQcTargetLabel(comment: IQcComment): string {
    if (comment.scope === 'clip') {
        return '样本';
    }
    const framePart = comment.frameNo != null ? `第 ${comment.frameNo} 帧` : '某帧';
    const label = comment.classLabel || '未命名标签';
    const track = comment.trackName || comment.trackId || comment.objectId || '-';
    return `${framePart} · ${label} · ${track}`;
}

/** 按整个样本的稳定轨迹或对象 ID 判断；样本批注不依赖任何标注对象。 */
export function isQcCommentTargetDeleted(
    comment: IQcComment,
    trackIds: ReadonlySet<string>,
    objectIds: ReadonlySet<string>,
): boolean {
    if (comment.scope === 'clip') return false;
    // 同轨迹的任意帧仍存在就保留正常状态，与 2D 的全帧对象判断一致。
    if (comment.trackId) return !trackIds.has(comment.trackId);
    return !!comment.objectId && !objectIds.has(comment.objectId);
}

/** 卡片正文只显示对象名，与2D一致；完整帧信息仍保留在定位数据中。 */
export function formatQcObjectName(comment: IQcComment): string {
    if (comment.scope === 'clip') return '样本';
    const name = comment.trackName || comment.trackId || comment.objectId || '未命名对象';
    return /^\d+$/.test(name) ? `${comment.classLabel || '对象'}${name}` : name;
}

/** 按审核批次分组并倒序展示；搜索头部命中整卡，正文命中只显示匹配条目。 */
export function groupQcComments(comments: IQcComment[], keyword = '') {
    const groups = new Map<
        string,
        { id: string; createdAt: string; reviewerName: string; comments: IQcComment[] }
    >();
    comments.forEach((comment) => {
        const id = comment.reviewId || `${comment.createdAt}:${comment.reviewerName}`;
        let group = groups.get(id);
        if (!group) {
            group = {
                id,
                createdAt: comment.createdAt,
                reviewerName: comment.reviewerName,
                comments: [],
            };
            groups.set(id, group);
        }
        group.comments.push(comment);
    });
    const query = keyword.trim().toLowerCase();
    return [...groups.values()]
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .flatMap((group) => {
            if (
                !query ||
                `${formatQcTime(group.createdAt)} ${group.reviewerName}`
                    .toLowerCase()
                    .includes(query)
            )
                return [group];
            const matches = group.comments.filter((comment) =>
                `${formatQcTargetLabel(comment)} ${formatQcObjectName(comment)} ${comment.content}`
                    .toLowerCase()
                    .includes(query),
            );
            return matches.length ? [{ ...group, comments: matches }] : [];
        });
}

export function formatQcTime(iso: string): string {
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
            d.getHours(),
        )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    } catch {
        return iso;
    }
}
