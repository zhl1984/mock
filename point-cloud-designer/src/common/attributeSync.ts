import { Box } from 'pc-render';
import { OPType, StatusType } from 'pc-editor';
import { cloneDeep, isEqual } from 'lodash';
import type Editor from './Editor';
import type { IObjectFrameSyncUpdate } from '../packages/pc-editor/common/CmdManager/cmd/SyncObjectFrames';

export const ATTRIBUTE_SYNC_FIELDS = [
    'customProperty1',
    'customProperty2',
    'customProperty3',
] as const;
export type AttributeSyncField = (typeof ATTRIBUTE_SYNC_FIELDS)[number];
export interface AttributeSyncOptions {
    startFrame: number;
    endFrame: number;
    size: boolean;
    attributes: AttributeSyncField[];
}

/** 连续帧中已有的立体框才可同步；审核、播放和保存期间保持只读。 */
export function canSynchronizeAttributes(editor: Editor, source?: Box, modal = false): boolean {
    const { state, bsState } = editor;
    return Boolean(
        source &&
            source.userData.trackId &&
            state.isSeriesFrame &&
            state.modeConfig.op === OPType.EXECUTE &&
            (state.status === StatusType.Default || (modal && state.status === StatusType.Modal)) &&
            !bsState.saving &&
            !bsState.submitting &&
            state.frames[state.frameIndex]?.loadState === 'complete' &&
            editor.dataManager.getFrameObject(editor.getCurrentFrame().id)?.includes(source)
    );
}

/** 统一校验闭区间，拒绝小数、倒序及越界，防止非界面调用绕过校验。 */
export function isAttributeSyncRangeValid(options: AttributeSyncOptions, total: number): boolean {
    return (
        [options.startFrame, options.endFrame, total].every(Number.isSafeInteger) &&
        options.startFrame >= 1 &&
        options.startFrame <= options.endFrame &&
        options.endFrame <= total
    );
}

/** 构建当前样本同轨迹已有帧的更新；仅尺寸与勾选属性进入命令，不复制位置或身份。 */
export function planAttributeSync(editor: Editor, source: Box, options: AttributeSyncOptions) {
    const updates: IObjectFrameSyncUpdate[] = [];
    let skippedSizes = 0;
    const fields = ATTRIBUTE_SYNC_FIELDS.filter((field) => options.attributes.includes(field));
    const { frames, frameIndex } = editor.state;
    if (
        !isAttributeSyncRangeValid(options, frames.length) ||
        !source.userData.trackId ||
        (!options.size && !fields.length)
    ) {
        return { updates, skippedSizes };
    }
    const validSize = source.scale.toArray().every((size) => Number.isFinite(size) && size > 0);
    frames.forEach((frame, index) => {
        // 来源帧、范围外帧及缺失对象均不处理，也不创建插帧。
        if (index === frameIndex || index + 1 < options.startFrame || index + 1 > options.endFrame)
            return;
        const object = editor.dataManager
            .getFrameObject(frame.id)
            ?.find(
                (item): item is Box =>
                    item instanceof Box && item.userData.trackId === source.userData.trackId
            );
        if (!object) return;
        if (options.size && !validSize) {
            skippedSizes++;
            return;
        }
        const attrs = cloneDeep(object.userData.attrs || {});
        fields.forEach((field) => {
            // 未填写字段同步为空值；复选数组逐帧克隆，避免后续编辑串帧。
            attrs[field] = cloneDeep(
                source.userData.attrs?.[field] ?? (field === 'customProperty3' ? [] : '')
            );
        });
        const attrsChanged = fields.length > 0 && !isEqual(attrs, object.userData.attrs || {});
        const sizeChanged = options.size && !source.scale.equals(object.scale);
        if (!attrsChanged && !sizeChanged) return;
        updates.push({
            object,
            frame,
            ...(sizeChanged ? { scale: source.scale.clone() } : {}),
            ...(attrsChanged ? { attrs } : {}),
        });
    });
    return { updates, skippedSizes };
}

/** 一批命令保留对象引用和选中状态，无变化时不生成撤销记录。 */
export function synchronizeAttributes(editor: Editor, source: Box, options: AttributeSyncOptions) {
    const plan = planAttributeSync(editor, source, options);
    if (plan.updates.length) editor.cmdManager.execute('sync-object-frames', plan.updates);
    return { updatedFrames: plan.updates.length, skippedSizes: plan.skippedSizes };
}
