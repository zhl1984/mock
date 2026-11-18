import { cloneDeep } from 'lodash';
import type { Vector3 } from 'three';
import type { Box } from 'pc-render';
import type { IFrame, IUserData } from '../../../type';
import CmdBase from '../CmdBase';

export interface IObjectFrameSyncUpdate {
    frame: IFrame;
    object: Box;
    scale?: Vector3;
    attrs?: IUserData['attrs'];
}

/** 多帧同步独立成一条历史记录，按真实目标帧发出更新和待保存状态。 */
export default class SyncObjectFrames extends CmdBase<
    IObjectFrameSyncUpdate[],
    IObjectFrameSyncUpdate[]
> {
    /** 首次执行保存被修改字段的原值；恢复时不触碰几何位置、朝向和来源标记。 */
    redo(): void {
        if (!this.undoData) {
            this.undoData = this.data.map((item) => ({
                frame: item.frame,
                object: item.object,
                ...(item.scale ? { scale: item.object.scale.clone() } : {}),
                ...('attrs' in item ? { attrs: cloneDeep(item.object.userData.attrs) } : {}),
            }));
        }
        this.apply(this.data);
    }

    /** 撤销整批目标帧，独立快照避免复选数组在撤销后与其他帧共享引用。 */
    undo(): void {
        if (this.undoData) this.apply(this.undoData);
    }

    /** 来源标记显式透传，通知现有属性监听器这不是手工关键帧编辑。 */
    private apply(updates: IObjectFrameSyncUpdate[]): void {
        updates.forEach((update) => {
            const { frame, object, scale, attrs } = update;
            // 尺寸只更新scale，矩阵及三视图沿用渲染器的统一更新流程。
            if (scale)
                this.editor.dataManager.setAnnotatesTransform(
                    object,
                    { scale: scale.clone() },
                    frame
                );
            if ('attrs' in update) {
                const data: IUserData & { annotateSource?: string } = {
                    attrs: cloneDeep(attrs),
                    annotateSource: object.userData.annotateSource,
                };
                this.editor.dataManager.setAnnotatesUserData(object, data, frame);
                this.editor.updateObjectRenderInfo(object);
            }
        });
    }
}
