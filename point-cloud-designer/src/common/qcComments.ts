import { getActiveClipId, getActiveDatasetKey } from './demoStore';
import type { DemoDatasetKey } from './datasetSelect';

const QC_PREFIX = 'car-demo-qc-comments-v1';

/** Fixed mock QC reviewer for demo. */
export const QC_REVIEWER_NAME = '质检员-张三';

export type QcCommentScope = 'clip' | 'object';

/** Stable English keys; UI shows Chinese labels. Missing → treat as required. */
export type QcCommentNature = 'suggested' | 'required';

export const QC_COMMENT_NATURE_DEFAULT: QcCommentNature = 'required';

export const QC_COMMENT_NATURE_OPTIONS: ReadonlyArray<{
    value: QcCommentNature;
    label: string;
}> = [
    { value: 'suggested', label: '建议修改' },
    { value: 'required', label: '必须修改' },
];

export interface IQcComment {
    id: string;
    scope: QcCommentScope;
    clipId: string;
    frameId?: string;
    /** 1-based frame number for display */
    frameNo?: number;
    trackId?: string;
    objectId?: string;
    classLabel?: string;
    trackName?: string;
    content: string;
    /** Comment severity; older records may omit — display as required. */
    nature?: QcCommentNature;
    reviewerName: string;
    createdAt: string;
}

export function resolveQcCommentNature(
    nature?: QcCommentNature | null,
): QcCommentNature {
    return nature === 'suggested' ? 'suggested' : QC_COMMENT_NATURE_DEFAULT;
}

export function formatQcNatureLabel(nature?: QcCommentNature | null): string {
    const key = resolveQcCommentNature(nature);
    return QC_COMMENT_NATURE_OPTIONS.find((o) => o.value === key)?.label || '必须修改';
}

export interface IQcClipTarget {
    scope: 'clip';
    clipId: string;
}

export interface IQcObjectTarget {
    scope: 'object';
    clipId: string;
    frameId?: string;
    frameNo?: number;
    trackId?: string;
    objectId?: string;
    classLabel?: string;
    trackName?: string;
}

export type IQcCommentTarget = IQcClipTarget | IQcObjectTarget;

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

function writeList(key: string, list: IQcComment[]) {
    localStorage.setItem(key, JSON.stringify(list));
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

export function addQcComment(
    target: IQcCommentTarget,
    content: string,
    opts?: {
        dataset?: DemoDatasetKey | string;
        reviewerName?: string;
        nature?: QcCommentNature;
    },
): IQcComment {
    const dataset = opts?.dataset || getActiveDatasetKey();
    const clipId = target.clipId || getActiveClipId();
    const key = qcCommentsStorageKey(dataset, clipId);
    const list = readList(key);
    const comment: IQcComment = {
        id: `qc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        scope: target.scope,
        clipId,
        content: content.trim(),
        nature: resolveQcCommentNature(opts?.nature),
        reviewerName: opts?.reviewerName || QC_REVIEWER_NAME,
        createdAt: new Date().toISOString(),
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
    list.unshift(comment);
    writeList(key, list);
    return comment;
}

export function formatQcTargetLabel(comment: IQcComment): string {
    if (comment.scope === 'clip') {
        return 'Clip 级';
    }
    const framePart = comment.frameNo != null ? `第 ${comment.frameNo} 帧` : '某帧';
    const label = comment.classLabel || '未命名标签';
    const track = comment.trackName || comment.trackId || comment.objectId || '-';
    return `${framePart} · ${label} · ${track}`;
}

export function formatQcTime(iso: string): string {
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
            d.getHours(),
        )}:${pad(d.getMinutes())}`;
    } catch {
        return iso;
    }
}
