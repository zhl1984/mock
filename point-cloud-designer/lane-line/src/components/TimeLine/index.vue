<template>
    <section class="bottom-operation-container" :aria-label="editor.lang('timeLine')">
        <ToolBar :state="iState" @updateTrackLine="updateTrackLine" />
        <div ref="zoomContainer" class="pc-timeline-body">
            <div class="pc-timeline-labels">
                <label class="pc-timeline-auto-load">
                    <span>{{ editor.lang('autoLoad') }}</span>
                    <a-switch
                        size="small"
                        :checked="editor.state.config.autoLoad"
                        :aria-label="editor.lang('autoLoad')"
                        :disabled="disabled"
                        @change="handleAutoLoad"
                    />
                </label>
                <span class="pc-timeline-object" :title="objectName">{{ objectName }}</span>
            </div>
            <div ref="trackScroll" class="pc-timeline-scroll">
                <div
                    ref="trackArea"
                    class="pc-timeline-track-area"
                    :style="trackStyle"
                    @pointerdown="handlePointerDown"
                    @pointermove="handlePointerMove"
                    @pointerup="handlePointerEnd"
                    @pointercancel="handlePointerEnd"
                    @lostpointercapture="handlePointerEnd"
                >
                    <TickLine
                        :frames="editor.state.frames"
                        :status="iState.annotationStatus"
                        :config="frameConfig"
                    />
                    <TrackLine
                        :trackList="iState.trackTargetLine.list"
                        :colorMap="iState.colorMap"
                        :msg-event="false"
                        :msg-tip="iState.tip"
                        :click="true"
                        :showStatus="true"
                        :annotates="iState.annotationStatus"
                        :spanWidth="iState.frameConfig.spanWidth"
                        :activeType="iState.activeType"
                    />
                </div>
            </div>
        </div>
    </section>
</template>
<script lang="ts" setup>
    import { computed, nextTick, ref, watch } from 'vue';
    import ToolBar from './toolbar.vue';
    import TickLine from './tickLine.vue';
    import TrackLine from './trackLine.vue';
    import useUI from '../../hook/useUI';
    import useBottom, { IConfig } from './useTimeLine';

    const { canChangeFrame } = useUI();
    const { editor, updateTrackLine, iState, zoomContainer, setConfig } = useBottom();
    const props = defineProps<{ config?: IConfig }>();
    const trackScroll = ref<HTMLElement>();
    const trackArea = ref<HTMLElement>();
    const dragging = ref(false);
    const disabled = computed(() => !canChangeFrame() || iState.play);
    const frameConfig = computed(() => ({ ...iState.frameConfig, disabled: disabled.value }));
    const trackStyle = computed(() => ({
        width: editor.state.frames.length * iState.frameConfig.spanWidth + 'px',
    }));
    // 与结果列表一样，纯数字轨迹名补上类别，自定义对象名保持原样。
    const objectName = computed(() => {
        const track = iState.trackTargetLine;
        if (!track.trackId) return editor.lang('selectObject');
        const data = track.list.find(Boolean);
        const label = data
            ? editor.getClassType(data)?.label || editor.getClassType(data)?.name || ''
            : '';
        return /^\d+$/.test(track.trackName) ? label + track.trackName : track.trackName || label;
    });

    /** 只切换资源加载策略，已加载帧颜色仍由真实资源状态决定。 */
    function handleAutoLoad(value: boolean | string | number): void {
        editor.dataResource.setLoadMode(value ? 'all' : 'near_2');
        editor.dataResource.load();
    }

    /** 用轨道整体坐标计算帧号，避免子元素和横向滚动造成偏移。 */
    function selectAtPointer(event: PointerEvent): void {
        if (!trackArea.value || disabled.value) return;
        const offset = event.clientX - trackArea.value.getBoundingClientRect().left;
        const index = Math.max(
            0,
            Math.min(
                editor.state.frames.length - 1,
                Math.floor(offset / iState.frameConfig.spanWidth),
            ),
        );
        if (index >= 0 && index !== editor.state.frameIndex) editor.loadFrame(index);
    }

    /** 刻度和状态格均可拖动，但不允许从补齐视口的虚拟刻度开始选帧。 */
    function handlePointerDown(event: PointerEvent): void {
        if (event.button !== 0 || disabled.value || !trackArea.value) return;
        const offset = event.clientX - trackArea.value.getBoundingClientRect().left;
        if (offset < 0 || offset >= editor.state.frames.length * iState.frameConfig.spanWidth)
            return;
        dragging.value = true;
        trackArea.value.setPointerCapture(event.pointerId);
        selectAtPointer(event);
    }

    /** 拖动按完整帧定位，不生成半帧位置。 */
    function handlePointerMove(event: PointerEvent): void {
        if (dragging.value) selectAtPointer(event);
    }

    /** 释放或丢失捕获后立即停止拖动。 */
    function handlePointerEnd(): void {
        dragging.value = false;
    }

    /** 当前帧改变及缩放后保持其可见，不干预其他有效滚动位置。 */
    async function keepCurrentVisible(): Promise<void> {
        await nextTick();
        const viewport = trackScroll.value;
        if (!viewport) return;
        const left = editor.state.frameIndex * iState.frameConfig.spanWidth;
        const right = left + iState.frameConfig.spanWidth;
        if (left < viewport.scrollLeft) viewport.scrollLeft = left;
        else if (right > viewport.scrollLeft + viewport.clientWidth)
            viewport.scrollLeft = Math.max(0, right - viewport.clientWidth);
    }

    watch(
        () => props.config,
        () => setConfig(props.config),
        { deep: true, immediate: true },
    );
    watch(
        () => [editor.state.frameIndex, editor.state.frames.length, iState.frameConfig.spanWidth],
        keepCurrentVisible,
    );
</script>
<style lang="less">
    .bottom-operation-container {
        --pc-timeline-panel: var(--pc-card-background, #0b1220);
        --pc-timeline-border: var(--pc-card-border, #20314a);
        --pc-timeline-control-border: #2a405d;
        --pc-timeline-text: #dce6f5;
        --pc-timeline-muted: #b7c4d7;
        --pc-timeline-disabled: #4f5d72;
        --pc-timeline-ruler: #0f1726;
        --pc-timeline-loaded: #455366;
        --pc-timeline-gray: #434a55;
        box-sizing: border-box;
        display: flex;
        position: relative;
        width: 100%;
        height: 104px;
        min-height: 104px;
        overflow: hidden;
        flex-direction: column;
        background: var(--pc-timeline-panel);
        color: var(--pc-timeline-text);
        text-align: left;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        line-height: normal;
    }
    .pc-timeline-body {
        display: grid;
        grid-template-columns: 108px minmax(0, 1fr);
        min-height: 0;
        flex: 1;
    }
    .pc-timeline-labels {
        display: grid;
        grid-template-rows: 34px 34px;
        row-gap: 2px;
        min-width: 0;
        font-size: 12px;
        line-height: normal;
    }
    .pc-timeline-auto-load {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 10px 0 12px;
        background: var(--pc-timeline-ruler);
    }
    .pc-timeline-auto-load .ant-switch {
        min-width: 28px;
        height: 16px;
        border: 0;
        line-height: 16px;
        background: #293d58;
        box-shadow: none;
    }
    /* 旧版开关用伪元素绘制滑块；移除边框后显式保持与2D相同的2px留白。 */
    .pc-timeline-auto-load .ant-switch::after {
        top: 2px;
        left: 2px;
    }
    .pc-timeline-auto-load .ant-switch-checked::after {
        left: calc(100% - 2px);
        margin-left: 0;
    }
    .pc-timeline-auto-load .ant-switch-checked {
        background: #1668dc;
        box-shadow: none;
    }
    .pc-timeline-object {
        overflow: hidden;
        padding: 0 12px;
        line-height: 34px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .pc-timeline-scroll {
        min-width: 0;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: thin;
    }
    .pc-timeline-track-area {
        position: relative;
        min-width: 100%;
        overflow: hidden;
        background: var(--pc-timeline-panel);
        user-select: none;
        touch-action: pan-y;
    }
</style>
