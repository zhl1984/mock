<template>
    <div ref="ruler" class="pc-timeline-ruler">
        <button
            v-for="item in rulerFrames"
            :key="item.frame"
            type="button"
            class="pc-timeline-frame"
            :class="item.className"
            :style="frameStyle"
            :disabled="item.disabled"
            :aria-label="frameLabel(item.frame)"
            :data-loaded="item.loaded"
            @click="selectFrame(item.frame)"
        >
            <span v-if="item.marked">{{ item.frame }}</span>
        </button>
    </div>
    <span v-if="frames.length" class="pc-timeline-playhead" :style="playheadStyle" />
</template>
<script lang="ts" setup>
    import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
    import { useInjectEditor } from '../../state';
    import * as locale from '../Header/lang';

    interface Frame {
        id: number | string;
        loadState: boolean | string;
    }
    const props = defineProps<{
        frames: Frame[];
        status: boolean[];
        config: {
            curFrameIndex: number;
            disabled?: boolean;
            interval?: number;
            spanWidth?: number;
        };
    }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const ruler = ref<HTMLElement>();
    const viewportWidth = ref(400);
    let resizeObserver: ResizeObserver | undefined;
    const frameWidth = computed(() => props.config.spanWidth ?? 20);
    const frameStyle = computed(() => ({ width: frameWidth.value + 'px' }));
    const playheadStyle = computed(() => ({
        left: (props.config.curFrameIndex - 0.5) * frameWidth.value + 'px',
    }));
    // 扩展刻度仅补齐视口，不增加真实帧的状态格或可选范围。
    const rulerFrames = computed(() =>
        Array.from(
            {
                length: Math.max(
                    20,
                    props.frames.length,
                    Math.ceil(viewportWidth.value / frameWidth.value),
                ),
            },
            (_, index) => {
                const frame = index + 1;
                const loaded =
                    props.frames[index]?.loadState === 'complete' ||
                    props.frames[index]?.loadState === true;
                return {
                    frame,
                    loaded,
                    marked: frame === 1 || frame % 5 === 0,
                    disabled: index >= props.frames.length || props.config.disabled,
                    className: {
                        'pc-timeline-frame--loaded': loaded,
                        'pc-timeline-frame--major': frame % 5 === 0,
                    },
                };
            },
        ),
    );

    /** 帧号文案复用语言包，支持键盘直接选择真实帧。 */
    function frameLabel(frame: number): string {
        return $$('timeline-frame', { n: frame });
    }

    /** 播放和绘制期间禁用切帧；补齐视口的刻度不能触发请求。 */
    function selectFrame(frame: number): void {
        if (
            props.config.disabled ||
            frame > props.frames.length ||
            frame - 1 === editor.state.frameIndex
        )
            return;
        editor.loadFrame(frame - 1);
    }

    onMounted(() => {
        // 容器显隐和右侧面板变化同样触发重算，不依赖窗口resize或延时猜测。
        const viewport = ruler.value?.parentElement?.parentElement;
        if (!viewport) return;
        resizeObserver = new ResizeObserver(([entry]) => {
            viewportWidth.value = entry.contentRect.width;
        });
        resizeObserver.observe(viewport);
    });
    onBeforeUnmount(() => resizeObserver?.disconnect());
</script>
<style lang="less">
    .pc-timeline-ruler {
        display: flex;
        height: 34px;
    }
    .pc-timeline-frame {
        position: relative;
        flex: 0 0 auto;
        height: 34px;
        padding: 0 0 3px;
        border: 0;
        background: var(--pc-timeline-ruler);
        color: var(--pc-timeline-text);
        cursor: pointer;
        font-family: inherit;
        font-size: 10px;
        line-height: normal;
    }
    .pc-timeline-frame:disabled {
        cursor: default;
    }
    .pc-timeline-frame--loaded {
        background: var(--pc-timeline-loaded);
    }
    .pc-timeline-frame::after {
        position: absolute;
        bottom: 0;
        left: 50%;
        width: 1px;
        height: 4px;
        background: var(--pc-timeline-text);
        opacity: 0.55;
        content: '';
    }
    .pc-timeline-frame--major::after {
        height: 9px;
    }
    .pc-timeline-frame:focus-visible {
        z-index: 2;
        outline: 1px solid #1677ff;
        outline-offset: -1px;
    }
    .pc-timeline-playhead {
        position: absolute;
        z-index: 3;
        top: 7px;
        bottom: 0;
        width: 1px;
        background: #fff;
        transform: translateX(-50%);
        pointer-events: none;
    }
    .pc-timeline-playhead::before {
        position: absolute;
        top: 0;
        left: 50%;
        width: 15px;
        height: 21px;
        background: #fff;
        clip-path: polygon(0 0, 100% 0, 100% 65%, 50% 100%, 0 65%);
        content: '';
        transform: translateX(-50%);
    }
</style>
