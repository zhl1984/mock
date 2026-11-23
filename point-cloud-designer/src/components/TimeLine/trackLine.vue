<template>
    <div class="atl-frame-grid">
        <button
            v-for="item in cells"
            :key="item.index"
            type="button"
            class="atl-frame-cell"
            :class="item.className"
            :style="item.style"
            :aria-label="frameLabel(item.index)"
            :disabled="disabled || !click"
            @click="selectFrame(item.index)"
        />
    </div>
</template>
<script lang="ts" setup>
    import { computed } from 'vue';
    import type { IUserData } from 'pc-editor';
    import { useInjectEditor } from '../../state';
    import useUI from '../../hook/useUI';
    import type { IMsgOption } from './useTimeLine';
    import * as locale from '../Header/lang';

    const props = defineProps<{
        trackList: IUserData[];
        annotates?: boolean[];
        colorMap: Record<string, string>;
        spanWidth: number;
        msgEvent?: boolean;
        click?: boolean;
        showStatus?: boolean;
        primary?: boolean;
        msgTip?: (option: IMsgOption) => void;
        errIndex?: number[];
        activeType?: { classType?: string; modelClass?: string };
    }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const { canChangeFrame, isPlay } = useUI();
    const disabled = computed(() => !canChangeFrame() || isPlay());
    // 状态格只对应真实帧。实心和虚线格共享1px外边框，虚线另外描绘内部轮廓。
    const cells = computed(() =>
        Array.from({ length: editor.state.frames.length }, (_, index) => {
            const data = props.trackList[index] as
                | (IUserData & { annotateSource?: string })
                | undefined;
            const color = data
                ? props.colorMap[data.classId ?? ''] ||
                  editor.getClassType(data)?.color ||
                  '#1677ff'
                : '#1677ff';
            const interpolated = data?.annotateSource === 'interpolated';
            const error = props.errIndex?.includes(index);
            return {
                index,
                className: {
                    'atl-frame-cell--interpolated': interpolated,
                    'atl-frame-cell--invalid':
                        editor.state.frames[index].dataStatus === 'INVALID',
                },
                style: {
                    width: props.spanWidth + 'px',
                    '--atl-label-color': color,
                    backgroundColor: error
                        ? '#ff3653'
                        : data && !interpolated
                          ? color
                          : 'var(--atl-gray)',
                },
            };
        }),
    );

    /** 帧格与刻度使用相同文案，便于键盘及读屏定位。 */
    function frameLabel(index: number): string {
        return $$('timeline-frame', { n: index + 1 });
    }

    /** 立体框绘制期间允许切帧，加载器负责取消草图并恢复工具。 */
    function selectFrame(index: number): void {
        if (!props.click || disabled.value || index === editor.state.frameIndex) return;
        editor.loadFrame(index);
    }
</script>

<style scoped>
/* Invalid source frames use the point cloud dataset status. */
.atl-frame-cell--invalid {
    outline: 1px solid #ff3653;
    outline-offset: -2px;
}
</style>
