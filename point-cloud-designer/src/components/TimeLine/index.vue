<template>
    <AnnotationTimeline
        embedded
        :translate="translate"
        :current-frame="editor.state.frameIndex + 1"
        :total-frames="editor.state.frames.length"
        :loaded-frames="loadedFrames"
        :invalid-frames="invalidFrames"
        :track-name="objectName"
        :track-color="trackColor"
        :keyframes="keyframes"
        :interpolated-frames="interpolatedFrames"
        :playback="playback"
        :navigation-disabled="!canChangeFrame()"
        :readonly="!canEdit()"
        :can-interpolate="!interpolateDisabled"
        :interpolation-hint="$$('timeline-interpolate-tip')"
        :is-keyframe="isKeyframe"
        :can-toggle-keyframe="!keyframeDisabled"
        :auto-load="editor.state.config.autoLoad"
        :auto-load-disabled="!canChangeFrame() || iState.play"
        :overlay="frameState.stackMode"
        :overlay-disabled="disable"
        :delete-disabled="deleteTrackDisabled"
        @frame-change="changeFrame"
        @auto-load-change="handleAutoLoad"
        @interpolate="onInterpolate"
        @keyframe-change="onToggleKeyframe"
        @overlay-change="onToggleStack"
        @request-delete-track="handleDeleteTrack"
    />
</template>

<script setup lang="ts">
    import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
    import AnnotationTimeline from '../../../../src/views/image-annotation-workbench/components/AnnotationTimeline.vue';
    import type { TimelinePlayback, TimelineTranslate } from '../../../../src/views/image-annotation-workbench/timeline-types';
    import { imageAnnotationTimeline } from '../../../../src/locales/messages/image-annotation-workbench';
    import useUI from '../../hook/useUI';
    import useBottom, { type IConfig } from './useTimeLine';
    import * as headerLocale from '../Header/lang';
    import { reinterpolateTrack, setObjectKeyframeOnFrame, resolveSelectedTrackId } from '../../common/objectKeyframes';
    import { useSelectedTrackId } from '../../hook/useSelectedTrackId';
    import { StatusType, type IUserData } from 'pc-editor';
    import { getStackMode, setStackMode as persistStackMode } from '../../common/demoStore';
    import { setStackMode as applyStackMode } from '../../common/stackFrames';

    const props = defineProps<{ config?: IConfig }>();
    const { editor, iState, setConfig, updateTrackLine } = useBottom();
    const { canEdit, canOperate, canChangeFrame } = useUI();
    const $$ = editor.bindLocale(headerLocale);
    const selectedTrackId = useSelectedTrackId();
    const currentFrame = computed(() => editor.state.frames[editor.state.frameIndex]);
    const frameState = reactive({ stackMode: getStackMode() });
    const deletingTrack = ref(false);
    const disable = computed(() => !canOperate() || iState.play);
    const deleteTrackBusy = computed(
        () =>
            editor.bsState.saving || editor.bsState.validing || editor.bsState.submitting ||
            editor.bsState.modifying || editor.state.status !== StatusType.Default || iState.play,
    );
    const deleteTrackDisabled = computed(
        () => deletingTrack.value || deleteTrackBusy.value || !selectedTrackId.value ||
            currentFrame.value?.loadState !== 'complete',
    );
    const keyframeDisabled = computed(
        () => disable.value || currentFrame.value?.loadState !== 'complete' ||
            !selectedTrackId.value || iState.trackTargetLine.trackId !== selectedTrackId.value ||
            !iState.trackTargetLine.list[editor.state.frameIndex],
    );
    const loadedFrames = computed(() =>
        editor.state.frames.flatMap((frame, index) => frame.loadState === 'complete' ? [index + 1] : []),
    );
    const invalidFrames = computed(() =>
        editor.state.frames.flatMap((frame, index) => frame.dataStatus === 'INVALID' ? [index + 1] : []),
    );
    type TimelineObject = IUserData & { annotateSource?: string };
    const trackObjects = computed(() => iState.trackTargetLine.list as TimelineObject[]);
    const keyframes = computed(() => trackObjects.value.flatMap((data, index) =>
        data && data.annotateSource !== 'interpolated' ? [index + 1] : [],
    ));
    const interpolatedFrames = computed(() => trackObjects.value.flatMap((data, index) =>
        data?.annotateSource === 'interpolated' ? [index + 1] : [],
    ));
    const trackClass = computed(() => {
        const item = trackObjects.value.find(Boolean);
        return item ? editor.getClassType(item) : undefined;
    });
    const trackColor = computed(() => trackClass.value?.color ?? '#1677ff');
    const objectName = computed(() => {
        const track = iState.trackTargetLine;
        if (!track.trackId) return editor.lang('selectObject');
        const label = trackClass.value?.label || trackClass.value?.name || '';
        return /^\d+$/.test(track.trackName) ? label + track.trackName : track.trackName || label;
    });

    const english: Partial<typeof imageAnnotationTimeline> = {
        title: 'Timeline', ariaLabel: 'Annotation timeline', controls: 'Timeline playback controls',
        autoLoad: 'Auto load', frame: 'Frame {frame}', loaded: 'Loaded', unloaded: 'Not loaded',
        current: 'Current frame', previous: 'Previous frame', next: 'Next frame',
        play: 'Play', pause: 'Pause', replay: 'Replay', decreaseSpeed: 'Decrease playback speed',
        increaseSpeed: 'Increase playback speed', speed: '{speed}x',
        playAtSpeed: 'Play ({speed}x)', pauseAtSpeed: 'Pause ({speed}x)',
        interpolate: 'Interpolate', keyframe: 'Keyframe', overlay: 'Stack frames',
        deleteTrack: 'Delete object in all frames',
    };

    /** 中文沿用2D文案，并兼容点云语言切换。 */
    const translate: TimelineTranslate = (key, values = {}) => {
        const name = key.slice('imageAnnotationTimeline.'.length) as keyof typeof imageAnnotationTimeline;
        const message = (editor.state.lang === 'en' ? english[name] : undefined) ?? imageAnnotationTimeline[name];
        return (message ?? key).replace(/\{(\w+)\}/g, (token, field) =>
            String(values[field] ?? token),
        );
    };

    /** 时间轴使用1开始的帧号，加载器使用0开始的索引。 */
    function changeFrame(frame: number): void {
        if (canChangeFrame() && !iState.play && frame !== editor.state.frameIndex + 1)
            void editor.loadFrame(frame - 1);
    }

    /** 仅切换点云资源预加载策略。 */
    function handleAutoLoad(enabled: boolean): void {
        editor.dataResource.setLoadMode(enabled ? 'all' : 'near_2');
        editor.dataResource.load();
    }

    /** 四档倍速沿用点云播放管理器。 */
    function changeSpeed(direction: -1 | 1): void {
        iState.playSpeed = Math.max(0.5, Math.min(4, iState.playSpeed * (direction === 1 ? 2 : 0.5)));
        editor.playManager.interval = Math.round(300 / iState.playSpeed);
    }

    /** 播放与暂停复用点云播放器的资源和工具状态管理。 */
    function togglePlayback(): void {
        if (iState.play) editor.playManager.stop();
        else play();
    }

    const playback = computed<TimelinePlayback>(() => ({
        playing: iState.play,
        speed: iState.playSpeed,
        disabled: !canOperate(),
        toggle: togglePlayback,
        replay: rePlay,
        changeSpeed,
    }));

    /** 固定对象与样本上下文；取消确认不执行命令，全帧删除作为一次撤销步骤。 */
    async function handleDeleteTrack(): Promise<void> {
        const trackId = selectedTrackId.value;
        if (!trackId || deleteTrackDisabled.value || !canEdit()) return;
        const frames = editor.state.frames;
        const name = iState.trackTargetLine.trackName || trackId;
        try {
            await editor.showConfirm({
                title: $$('timeline-delete-track'),
                subTitle: $$('timeline-delete-track-confirm', { name }),
                okText: editor.lang('btnDelete'),
                cancelText: editor.lang('btnCancelText'),
                okDanger: true,
                centered: true,
            });
        } catch {
            // 确认弹窗通过拒绝 Promise 表达取消，不修改对象及撤销历史。
            return;
        }
        // 弹窗期间若切换样本或进入只读模式，原上下文不可再执行删除。
        if (editor.state.frames !== frames || !canEdit() || deleteTrackBusy.value) return;
        deletingTrack.value = true;
        try {
            // 对象结果可能尚未缓存；全帧删除必须包含未查看过的帧，且不能覆盖已编辑帧。
            await editor.loadManager.loadAllObjects();
            if (editor.state.frames !== frames || !canEdit() || deleteTrackBusy.value) return;
            if (frames.some((frame) => !editor.dataManager.getFrameObject(frame.id))) {
                editor.showMsg('error', $$('timeline-delete-load-error'));
                return;
            }
            editor.trackManager.deleteObjectByTrack(trackId, frames);
            if (resolveSelectedTrackId(editor) === trackId) editor.selectObject();
        } finally {
            deletingTrack.value = false;
        }
    }
    const isKeyframe = computed(() => {
        if (!selectedTrackId.value) return false;
        // 标注数据并非深度响应式，使用时间轴事件刷新后的对象快照驱动勾选回显。
        const data = iState.trackTargetLine.list[editor.state.frameIndex] as
            | (IUserData & { annotateSource?: string })
            | undefined;
        return Boolean(data && data.annotateSource !== 'interpolated');
    });
    // 复用事件刷新的轨迹快照，关键帧切换及撤销后立即同步按钮，不计入插值帧。
    const interpolateDisabled = computed(() => {
        const track = iState.trackTargetLine;
        if (disable.value || !selectedTrackId.value || track.trackId !== selectedTrackId.value)
            return true;
        const keyframes = track.list.filter(
            (data: IUserData & { annotateSource?: string }) =>
                data && data.annotateSource !== 'interpolated',
        );
        return keyframes.length < 2;
    });
    /** 至少两个关键帧才允许主动插帧，保留播放和绘制期间的操作保护。 */
    function onInterpolate() {
        if (!canEdit() || interpolateDisabled.value) return;
        const trackId = resolveSelectedTrackId(editor);
        if (!trackId) {
            editor.showMsg('warning', '请先选中需要插值的轨迹对象');
            return;
        }
        const n = reinterpolateTrack(editor, trackId);
        if (n > 0) {
            editor.showMsg('success', `已重新插值 ${n} 帧`);
            updateTrackLine(true);
        } else {
            editor.showMsg('warning', '未生成插值：请确保该对象至少有 2 个关键帧');
        }
    }

    /** 从实际对象读取状态，切换成功后立即刷新时间轴和复选框，不删除对象。 */
    function onToggleKeyframe(next: boolean) {
        if (!canEdit() || keyframeDisabled.value) return;
        const trackId = resolveSelectedTrackId(editor);
        if (!trackId) {
            editor.showMsg('warning', '请先选中一个对象');
            return;
        }

        if (!setObjectKeyframeOnFrame(editor, trackId, editor.state.frameIndex, next)) return;
        updateTrackLine(true);
        editor.showMsg('success', next ? '已标记为关键帧' : '已取消关键帧');
    }

    /** 叠帧继续复用原预览与偏好设置，不修改当前对象数据。 */
    async function onToggleStack(enabled: boolean) {
        frameState.stackMode = enabled;
        persistStackMode(frameState.stackMode);
        await applyStackMode(editor, frameState.stackMode);
        editor.showMsg('success', frameState.stackMode ? $$('stack-tip') : '已切换为单帧');
    }
    /** 复用原重播起点及播放管理器，避免多个播放计时器并存。 */
    async function rePlay() {
        if (editor.playManager.playing) {
            editor.playManager.stop();
        }
        await editor.loadFrame(iState.playStart, false);
        play();
    }

    /** 点云播放要求下一帧资源可用，保留既有资源保护。 */
    function play() {
        const { frames, frameIndex } = editor.state;
        const pState = iState;
        const nextData = frames[frameIndex + 1];
        if (!nextData || nextData.loadState !== 'complete') {
            editor.showMsg('warning', editor.lang('noPlayData'));
            return;
        }

        pState.play = true;
        pState.playStart = frameIndex;
        editor.playManager.play();
    }

    watch(() => props.config, setConfig, { deep: true, immediate: true });
    onBeforeUnmount(() => editor.playManager.stop());
</script>
