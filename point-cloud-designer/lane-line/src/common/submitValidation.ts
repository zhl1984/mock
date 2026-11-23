import { Box } from 'pc-render';
import { IAttr, IClassType } from 'pc-editor';
import Editor from './Editor';

function empty(v: any) {
    return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

export function validateBeforeSubmit(editor: Editor): string[] {
    const issues: string[] = [];
    const { frames } = editor.state;

    frames.forEach((frame, frameIndex) => {
        const objects = (editor.dataManager.getFrameObject(frame.id) || []).filter(
            (o) => o instanceof Box,
        ) as Box[];

        const trackCount = new Map<string, number>();
        objects.forEach((obj) => {
            const tid = obj.userData.trackId || '';
            if (!tid) {
                issues.push(`第 ${frameIndex + 1} 帧：存在缺少 TrackingId 的对象`);
                return;
            }
            trackCount.set(tid, (trackCount.get(tid) || 0) + 1);
        });
        trackCount.forEach((count, tid) => {
            if (count > 1) {
                issues.push(
                    `第 ${frameIndex + 1} 帧：TrackingId「${tid}」冲突（出现 ${count} 次）`,
                );
            }
        });

        objects.forEach((obj) => {
            const classConfig = editor.getClassType(obj.userData) as IClassType | undefined;
            if (!classConfig) {
                issues.push(
                    `第 ${frameIndex + 1} 帧 / Track ${obj.userData.trackName || '-'}：未设置标签`,
                );
                return;
            }
            const attrs = (classConfig.attrs || []) as (IAttr & { scope?: string })[];
            const values = obj.userData.attrs || {};
            attrs.forEach((attr) => {
                if (!attr.required) return;
                if (empty(values[attr.id]) && empty(values[attr.name]) && empty(values[attr.key])) {
                    issues.push(
                        `第 ${frameIndex + 1} 帧 / #${obj.userData.trackName || '-'}（${
                            classConfig.label || classConfig.name
                        }）：必填属性「${attr.label || attr.name}」未填写`,
                    );
                }
            });
        });
    });

    return issues;
}
