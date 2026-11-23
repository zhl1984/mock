import type { IObject, IFrame } from 'pc-editor';
import type { IQcComment } from './qcComments';

/** 使用当前样本的真实帧和轨迹生成批注种子，避免点击样例时无法定位。 */
export function createQcCommentSamples(
    clipId: string,
    frames: Pick<IFrame, 'id'>[],
    objectsMap: Record<
        string,
        Pick<IObject, 'trackId' | 'frontId' | 'uuid' | 'classId' | 'classType' | 'trackName'>[]
    >,
    getLabel: (classId: string) => string,
): IQcComment[] {
    const targets: Array<{
        frame: Pick<IFrame, 'id'>;
        object: Pick<
            IObject,
            'trackId' | 'frontId' | 'uuid' | 'classId' | 'classType' | 'trackName'
        >;
        frameNo: number;
    }> = [];
    const seen = new Set<string>();
    frames.forEach((frame, index) => {
        (objectsMap[frame.id] || []).forEach((object) => {
            const key = `${index === 0 ? 'first' : 'later'}:${object.trackId}`;
            // 同一轨迹仅取首帧与后续帧各一条，避免示例刷满同一对象。
            if (!object.trackId || seen.has(key) || targets.length >= 4) return;
            seen.add(key);
            targets.push({ frame, object, frameNo: index + 1 });
        });
    });
    // 清空过标注的样本没有可绑定对象，不重新生成样本或对象示例。
    if (!targets.length) return [];
    const recent = `${clipId}-review-demo-2`;
    const older = `${clipId}-review-demo-1`;
    const comments: IQcComment[] = [
        {
            id: `${clipId}-qc-sample`,
            clipId,
            scope: 'clip',
            content: '请检查当前样本中车辆与行人的框体是否贴合点云。',
            nature: 'suggested',
            reviewerName: '张三',
            createdAt: '2026-10-28T10:30:00+08:00',
            reviewId: recent,
        },
    ];
    const reasons = [
        '立体框前边缘未贴合车头，请调整框体长度。',
        '对象名称与实际目标不一致，请核对后修改。',
        '目标底部未贴合点云，请检查框体高度。',
        '相邻帧的框体朝向有偏差，建议核对运动方向。',
    ];
    // 近期与历史审核均绑定至少一个真实对象，避免默认样本只有一张卡。
    const recentObjectCount = Math.min(2, Math.max(1, targets.length - 1));
    targets.forEach(({ frame, object, frameNo }, index) =>
        comments.push({
            id: `${clipId}-qc-object-${index}`,
            clipId,
            scope: 'object',
            frameId: frame.id,
            frameNo,
            trackId: object.trackId,
            objectId: object.frontId || object.uuid,
            classLabel: getLabel(object.classId || object.classType || ''),
            trackName: object.trackName,
            content: reasons[index],
            nature: index === 3 ? 'suggested' : 'required',
            reviewerName: index < recentObjectCount ? '张三' : '李四',
            createdAt:
                index < recentObjectCount
                    ? '2026-10-28T10:30:00+08:00'
                    : '2026-10-27T16:20:00+08:00',
            reviewId: index < recentObjectCount ? recent : older,
        }),
    );
    // 仅有一个对象的样本也提供第二轮审核卡片，内容仍关联真实对象。
    if (targets.length === 1)
        comments.push({
            ...comments[1],
            id: `${clipId}-qc-history`,
            content: '建议检查对象中心位置与点云是否一致。',
            nature: 'suggested',
            reviewerName: '李四',
            createdAt: '2026-10-27T16:20:00+08:00',
            reviewId: older,
        });
    return comments;
}
