import { computed, ref } from 'vue';
import { Box } from 'pc-render';
import { StatusType } from 'pc-editor';
import type { IFrame } from 'pc-editor';
import { useInjectEditor } from '../../state';
import {
    canSynchronizeAttributes,
    synchronizeAttributes,
    type AttributeSyncOptions,
} from '../../common/attributeSync';
import * as locale from './lang';

/** 属性面板的同步流程；只加载标注，不加载各帧点云或相机资源。 */
export default function useAttributeSync(getObjectId: () => string) {
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const open = ref(false);
    const busy = ref(false);
    const currentFrame = ref(1);
    const totalFrames = ref(1);
    let context: { source: Box; frame: IFrame; frames: IFrame[] } | undefined;
    const source = computed(() => {
        // dataMap本身不是响应式，空列表时也必须订阅面板的对象ID变化。
        const objectId = getObjectId();
        const frame = editor.state.frames[editor.state.frameIndex];
        return (
            frame &&
            editor.dataManager
                .getFrameObject(frame.id)
                ?.find((object): object is Box => object instanceof Box && object.uuid === objectId)
        );
    });
    const disabled = computed(() => busy.value || !canSynchronizeAttributes(editor, source.value));

    /** 打开前补齐同一样本的标注，避免只同步已访问过的帧。 */
    async function handleOpen(): Promise<void> {
        if (disabled.value || !source.value) return;
        const captured = {
            source: source.value,
            frame: editor.getCurrentFrame(),
            frames: editor.state.frames,
        };
        busy.value = true;
        try {
            await editor.loadManager.loadAllObjects();
            // 加载期间切帧、换样本或切换对象后，旧来源不能再用于同步。
            if (!isCurrentContext(captured) || !canSynchronizeAttributes(editor, captured.source))
                return;
            if (captured.frames.some((frame) => !editor.dataManager.getFrameObject(frame.id))) {
                editor.showMsg('error', $$('sync-load-error'));
                return;
            }
            context = captured;
            currentFrame.value = editor.state.frameIndex + 1;
            totalFrames.value = captured.frames.length;
            editor.state.status = StatusType.Modal;
            open.value = true;
        } catch (error) {
            console.error('Multi-frame synchronization initialization failed', error);
            editor.showMsg('error', $$('sync-load-error'));
        } finally {
            busy.value = false;
        }
    }

    /** 对象与帧集合均需保持原身份，避免异步返回后写入另一个样本。 */
    function isCurrentContext(value: NonNullable<typeof context>): boolean {
        return (
            value.frames === editor.state.frames &&
            value.frame === editor.getCurrentFrame() &&
            value.source === source.value
        );
    }

    /** 关闭仅清理界面状态，不执行命令或修改标注。 */
    function handleCancel(): void {
        if (busy.value) return;
        open.value = false;
        context = undefined;
        if (editor.state.status === StatusType.Modal) editor.state.status = StatusType.Default;
    }

    /** 校验来源后一次提交，命令执行时仍保留Modal状态以阻止画布快捷键。 */
    function handleConfirm(options: AttributeSyncOptions): void {
        if (busy.value) return;
        if (
            !context ||
            !isCurrentContext(context) ||
            !canSynchronizeAttributes(editor, context.source, true)
        ) {
            editor.showMsg('warning', $$('sync-expired'));
            handleCancel();
            return;
        }
        busy.value = true;
        try {
            const result = synchronizeAttributes(editor, context.source, options);
            editor.showMsg(
                'success',
                result.updatedFrames
                    ? $$('sync-success', { n: result.updatedFrames })
                    : $$('sync-unchanged')
            );
            if (result.skippedSizes)
                editor.showMsg('warning', $$('sync-skipped', { n: result.skippedSizes }));
        } finally {
            busy.value = false;
        }
        handleCancel();
    }

    return {
        open,
        busy,
        disabled,
        currentFrame,
        totalFrames,
        handleOpen,
        handleCancel,
        handleConfirm,
    };
}
