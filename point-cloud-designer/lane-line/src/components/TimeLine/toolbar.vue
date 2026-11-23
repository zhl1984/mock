<template>
    <a-config-provider :auto-insert-space-in-button="false">
        <header class="pc-timeline-toolbar">
            <strong class="pc-timeline-title">{{ editor.lang('timeLine') }}</strong>
            <div class="pc-timeline-controls">
                <a-tooltip :title="editor.lang('speedDown', { n: state.playSpeed })">
                    <span class="pc-atc-tooltip"
                        ><a-button
                            class="pc-atc-icon"
                            :disabled="speedDownDisabled"
                            :aria-label="$$('timeline-slower')"
                            @click="onChangeSpeed(-1)"
                            ><template #icon><FastBackwardFilled /></template></a-button
                    ></span>
                </a-tooltip>
                <a-button
                    class="pc-atc-icon pc-atc-replay"
                    :disabled="!canOperate()"
                    :title="editor.lang('replay')"
                    :aria-label="editor.lang('replay')"
                    @click="onAction('Replay')"
                    ><template #icon><ReloadOutlined /></template
                ></a-button>
                <a-button
                    class="pc-atc-icon"
                    :disabled="isPreDisabled"
                    :title="editor.lang('pre')"
                    :aria-label="editor.lang('pre')"
                    @click="onAction('PreFrame')"
                    ><template #icon><StepBackwardFilled /></template
                ></a-button>
                <a-input
                    v-model:value="inputFrame"
                    class="pc-atc-frame"
                    inputmode="numeric"
                    :aria-label="$$('timeline-current')"
                    :disabled="frameDisabled"
                    @pressEnter="handleFrameCommit"
                    @blur="handleFrameCommit"
                />
                <span class="pc-atc-total">/ {{ total }}</span>
                <a-button
                    class="pc-atc-icon"
                    :disabled="isNextDisabled"
                    :title="editor.lang('next')"
                    :aria-label="editor.lang('next')"
                    @click="onAction('NextFrame')"
                    ><template #icon><StepForwardFilled /></template
                ></a-button>
                <a-tooltip :title="playTitle"
                    ><span class="pc-atc-tooltip"
                        ><a-button
                            class="pc-atc-icon pc-atc-play"
                            :aria-label="playTitle"
                            :disabled="!canOperate()"
                            @click="onAction(state.play ? 'Stop' : 'Play')"
                            ><template #icon
                                ><component :is="playIcon" /></template></a-button></span
                ></a-tooltip>
                <a-tooltip :title="editor.lang('speedUp', { n: state.playSpeed })"
                    ><span class="pc-atc-tooltip"
                        ><a-button
                            class="pc-atc-icon"
                            :disabled="speedUpDisabled"
                            :aria-label="$$('timeline-faster')"
                            @click="onChangeSpeed(1)"
                            ><template #icon><FastForwardFilled /></template></a-button></span
                ></a-tooltip>
                <a-button
                    v-if="canEdit()"
                    class="pc-atc-command"
                    :disabled="interpolateDisabled"
                    :title="$$('timeline-interpolate-tip')"
                    :aria-label="$$('btn-interpolate')"
                    @click="onInterpolate"
                    >{{ $$('btn-interpolate') }}</a-button
                >
                <a-checkbox
                    v-if="canEdit()"
                    class="pc-atc-toggle"
                    :checked="isKeyframe"
                    :disabled="keyframeDisabled"
                    :aria-label="$$('btn-keyframe')"
                    @change="onToggleKeyframe"
                    >{{ $$('btn-keyframe') }}</a-checkbox
                >
                <a-checkbox
                    class="pc-atc-toggle"
                    :checked="frameState.stackMode"
                    :disabled="disable"
                    :aria-label="$$('btn-stack')"
                    @change="onToggleStack"
                    >{{ $$('btn-stack') }}</a-checkbox
                >
            </div>
            <a-button
                v-if="canEdit()"
                class="pc-timeline-delete"
                :disabled="deleteTrackDisabled"
                :title="$$('timeline-delete-track')"
                :aria-label="$$('timeline-delete-track')"
                @click="handleDeleteTrack"
                ><template #icon><DeleteOutlined /></template
            ></a-button>
        </header>
    </a-config-provider>
</template>
<script lang="ts" setup>
    import * as _ from 'lodash';
    import { ref, computed, watch, reactive } from 'vue';

    import useUI from '../../hook/useUI';
    import { IBottomState } from './useTimeLine';
    import * as headerLocale from '../Header/lang';
    import {
        FastBackwardFilled,
        FastForwardFilled,
        StepBackwardFilled,
        StepForwardFilled,
        ReloadOutlined,
        CaretRightFilled,
        PauseOutlined,
        DeleteOutlined,
    } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import {
        reinterpolateTrack,
        setObjectKeyframeOnFrame,
        resolveSelectedTrackId,
        isTrackKeyframeOnFrame,
    } from '../../common/objectKeyframes';
    import { useSelectedTrackId } from '../../hook/useSelectedTrackId';
    import { StatusType, type IUserData } from 'pc-editor';
    import { getStackMode, setStackMode as persistStackMode } from '../../common/demoStore';
    import { setStackMode as applyStackMode } from '../../common/stackFrames';
    const props = defineProps<{
        state: IBottomState;
    }>();
    const { canEdit, canOperate, canChangeFrame } = useUI();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(headerLocale);
    const iState = reactive({
        // autoLoad: false,
        frameIndex: editor.state.frameIndex + 1,
    });
    const frameState = reactive({
        stackMode: getStackMode(),
    });
    const currentFrame = computed(() => editor.state.frames[editor.state.frameIndex]);
    const selectedTrackId = useSelectedTrackId();
    const deletingTrack = ref(false);
    const deleteTrackBusy = computed(
        () =>
            editor.bsState.saving ||
            editor.bsState.validing ||
            editor.bsState.submitting ||
            editor.bsState.modifying ||
            editor.state.status !== StatusType.Default ||
            props.state.play,
    );
    const deleteTrackDisabled = computed(
        () =>
            deletingTrack.value ||
            deleteTrackBusy.value ||
            !selectedTrackId.value ||
            currentFrame.value?.loadState !== 'complete',
    );
    /** 固定对象与样本上下文；取消确认不执行命令，全帧删除作为一次撤销步骤。 */
    async function handleDeleteTrack(): Promise<void> {
        const trackId = selectedTrackId.value;
        if (!trackId || deleteTrackDisabled.value || !canEdit()) return;
        const frames = editor.state.frames;
        const name = props.state.trackTargetLine.trackName || trackId;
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
        const data = props.state.trackTargetLine.list[editor.state.frameIndex] as
            | (IUserData & { annotateSource?: string })
            | undefined;
        return Boolean(data && data.annotateSource !== 'interpolated');
    });
    // 复用事件刷新的轨迹快照，关键帧切换及撤销后立即同步按钮，不计入插值帧。
    const interpolateDisabled = computed(() => {
        const track = props.state.trackTargetLine;
        if (disable.value || !selectedTrackId.value || track.trackId !== selectedTrackId.value)
            return true;
        const keyframes = track.list.filter(
            (data: IUserData & { annotateSource?: string }) =>
                data && data.annotateSource !== 'interpolated',
        );
        return keyframes.length < 2;
    });
    const inputFrame = ref<string | number>(editor.state.frameIndex + 1);
    const speedDownDisabled = computed(() => !canOperate() || props.state.playSpeed <= 0.5);
    const speedUpDisabled = computed(() => !canOperate() || props.state.playSpeed >= 4);
    const keyframeDisabled = computed(
        () =>
            disable.value ||
            currentFrame.value?.loadState !== 'complete' ||
            !selectedTrackId.value ||
            props.state.trackTargetLine.trackId !== selectedTrackId.value ||
            !props.state.trackTargetLine.list[editor.state.frameIndex],
    );
    const playIcon = computed(() => (props.state.play ? PauseOutlined : CaretRightFilled));
    const playTitle = computed(() =>
        props.state.play ? editor.lang('pause') : editor.lang('play', { n: props.state.playSpeed }),
    );
    /** 输入提交统一规范为合法整数，空值或非法值还原当前帧。 */
    function handleFrameCommit(): void {
        const value = Number(inputFrame.value);
        if (!frameDisabled.value && String(inputFrame.value).trim() && Number.isFinite(value)) {
            iState.frameIndex = Math.max(1, Math.min(total.value, Math.floor(value)));
            changeFrameIndex('Input');
        }
        inputFrame.value = iState.frameIndex;
    }
    watch(
        () => editor.state.frameIndex,
        (index) => {
            inputFrame.value = index + 1;
        },
    );
    const emit = defineEmits(['updateTrackLine']);

    watch(
        () => editor.state.frameIndex,
        () => {
            if (iState.frameIndex !== editor.state.frameIndex + 1)
                iState.frameIndex = editor.state.frameIndex + 1;
        },
        { immediate: true },
    );

    const isPreDisabled = computed(() => {
        return editor.state.frameIndex <= 0 || frameDisabled.value;
    });
    const isNextDisabled = computed(() => {
        return editor.state.frameIndex >= editor.state.frames.length - 1 || frameDisabled.value;
    });
    const total = computed(() => {
        return editor.state.frames.length;
    });

    type IBarAction = 'Replay' | 'PreFrame' | 'NextFrame' | 'Play' | 'Stop';

    /** 四档倍速沿用点云播放管理器，边界不循环。 */
    function onChangeSpeed(dir: 1 | -1) {
        const state = props.state;
        const scale = dir === 1 ? 2 : 0.5;
        state.playSpeed *= scale;
        state.playSpeed = Math.max(0.5, Math.min(4, state.playSpeed));
        editor.playManager.interval = Math.round(300 / state.playSpeed);
    }
    /** 播放和切帧统一走原编辑器，保持草稿保存和对象选择逻辑。 */
    function onAction(action: IBarAction) {
        const { frames } = editor.state;
        switch (action) {
            case 'Replay':
                rePlay();
                break;
            case 'PreFrame':
                iState.frameIndex = Math.max(1, Math.min(frames.length, iState.frameIndex - 1));
                changeFrameIndex('Previous');
                break;
            case 'NextFrame':
                iState.frameIndex = Math.max(1, Math.min(frames.length, iState.frameIndex + 1));
                changeFrameIndex('Next');
                break;
            case 'Play':
                play();
                break;
            case 'Stop':
                editor.playManager.stop();
                break;
        }
    }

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
            emit('updateTrackLine', true);
        } else {
            editor.showMsg('warning', '未生成插值：请确保该对象至少有 2 个关键帧');
        }
    }

    /** 从实际对象读取状态，切换成功后立即刷新时间轴和复选框，不删除对象。 */
    function onToggleKeyframe() {
        if (!canEdit() || keyframeDisabled.value) return;
        const trackId = resolveSelectedTrackId(editor);
        if (!trackId) {
            editor.showMsg('warning', '请先选中一个对象');
            return;
        }

        const next = !isTrackKeyframeOnFrame(editor, trackId, editor.state.frameIndex);
        if (!setObjectKeyframeOnFrame(editor, trackId, editor.state.frameIndex, next)) return;
        emit('updateTrackLine', true);
        editor.showMsg('success', next ? '已标记为关键帧' : '已取消关键帧');
    }

    /** 叠帧继续复用原预览与偏好设置，不修改当前对象数据。 */
    async function onToggleStack() {
        frameState.stackMode = !frameState.stackMode;
        persistStackMode(frameState.stackMode);
        await applyStackMode(editor, frameState.stackMode);
        editor.showMsg('success', frameState.stackMode ? $$('stack-tip') : '已切换为单帧');
    }

    /** 复用原重播起点及播放管理器，避免多个播放计时器并存。 */
    async function rePlay() {
        if (editor.playManager.playing) {
            editor.playManager.stop();
        }
        await editor.loadFrame(props.state.playStart, false);
        play();
    }

    /** 点云播放要求下一帧资源可用，保留既有资源保护。 */
    function play() {
        const { frames, frameIndex } = editor.state;
        const pState = props.state;
        const nextData = frames[frameIndex + 1];
        if (!nextData || nextData.loadState !== 'complete') {
            editor.showMsg('warning', editor.lang('noPlayData'));
            return;
        }

        pState.play = true;
        pState.playStart = frameIndex;
        editor.playManager.play();
    }

    /** 合并回车与失焦触发的相同跳帧请求。 */
    const changeFrameIndex = _.debounce((_method: 'Input' | 'Next' | 'Previous') => {
        if (!iState.frameIndex) iState.frameIndex = 1;
        editor.loadFrame(iState.frameIndex - 1);
    }, 300);

    const disable = computed(() => {
        return !canOperate() || props.state.play;
    });
    const frameDisabled = computed(() => !canChangeFrame() || props.state.play);
</script>
<style lang="less">
    .pc-timeline-toolbar {
        display: grid;
        grid-template-columns: minmax(72px, 1fr) minmax(0, max-content) minmax(0, 1fr);
        height: 36px;
        flex: 0 0 36px;
        align-items: center;
        padding: 0 12px;
        overflow-x: auto;
    }
    .pc-timeline-title {
        font-size: 14px;
        line-height: normal;
        color: var(--pc-timeline-text);
    }
    .pc-timeline-delete.ant-btn {
        justify-self: end;
        width: 25px;
        height: 25px;
        padding: 0;
        border: 1px solid var(--pc-timeline-control-border, #2a405d);
        border-radius: 5px;
        background: var(--pc-timeline-panel, #0b1220);
        color: var(--pc-timeline-text);
    }
    .pc-timeline-delete.ant-btn:disabled {
        color: var(--pc-timeline-disabled, #4f5d72);
    }
    .pc-timeline-delete.ant-btn:not(:disabled):hover {
        color: #1677ff;
        border-color: currentColor;
    }
    .pc-timeline-controls {
        display: flex;
        width: max-content;
        max-width: 100%;
        align-items: center;
        gap: 6px;
        padding: 1px 0;
        overflow-x: auto;
        scrollbar-width: none;
        font-size: 12px;
        line-height: normal;
    }
    .pc-timeline-controls::-webkit-scrollbar {
        display: none;
    }
    .pc-atc-tooltip {
        display: inline-flex;
        flex-shrink: 0;
    }
    .pc-timeline-controls .pc-atc-icon,
    .pc-timeline-controls .pc-atc-command,
    .pc-timeline-controls .pc-atc-toggle,
    .pc-timeline-controls .pc-atc-frame {
        box-sizing: border-box;
        height: 25px;
        flex-shrink: 0;
        border: 1px solid var(--pc-timeline-control-border);
        border-radius: 5px;
        background: var(--pc-timeline-panel);
        color: var(--pc-timeline-text);
        box-shadow: 0 1px 2px rgb(0 0 0 / 8%);
        font-family: inherit;
        font-weight: 400;
    }
    .pc-timeline-controls .pc-atc-icon {
        display: inline-flex;
        width: 25px;
        align-items: center;
        justify-content: center;
        padding: 0;
        font-size: 16px;
    }
    .pc-atc-icon .anticon {
        font-size: inherit;
        display: block;
        width: 1em;
        height: 1em;
        line-height: 0;
        transform: scale(1.143);
    }
    .pc-atc-replay .anticon {
        font-size: 14px;
    }
    .pc-timeline-controls .pc-atc-icon:disabled,
    .pc-timeline-controls .pc-atc-command:disabled,
    .pc-timeline-controls .pc-atc-frame:disabled,
    .pc-timeline-controls .pc-atc-toggle.ant-checkbox-wrapper-disabled {
        color: var(--pc-timeline-disabled);
    }
    .pc-timeline-controls .pc-atc-play:not(:disabled) {
        color: #69a9ff;
    }
    .pc-timeline-controls .pc-atc-frame {
        width: 60px;
        padding: 0 8px;
        line-height: 23px;
        text-align: center;
        font-size: 14px;
    }
    .pc-atc-total {
        display: inline-flex;
        height: 25px;
        min-width: 30px;
        align-items: center;
        flex-shrink: 0;
        color: var(--pc-timeline-muted);
        line-height: 1;
        white-space: nowrap;
        font-size: 14px;
    }
    .pc-timeline-controls .pc-atc-command {
        width: auto;
        padding: 0 10px;
        line-height: 23px;
        font-size: inherit;
    }
    .pc-timeline-controls .pc-atc-toggle {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin: 0;
        padding: 0 5px;
        white-space: nowrap;
        font-size: inherit;
        line-height: 1.5714286;
    }
    /* Ant4在复选框尾部保留清理伪元素；同样的flex项保证文案与按钮宽度一致。 */
    .pc-atc-toggle::after {
        display: block;
        content: '';
    }
    .pc-atc-toggle .ant-checkbox {
        top: 0;
    }
    .pc-atc-toggle .ant-checkbox-inner {
        width: 14px;
        height: 14px;
        border-radius: 4px;
        background: #0b1220;
        border-color: #2a405d;
    }
    .pc-atc-toggle .ant-checkbox-checked .ant-checkbox-inner {
        background: #1668dc;
        border-color: #1668dc;
    }
    .pc-atc-toggle .ant-checkbox + span {
        padding: 0;
    }
    .pc-atc-toggle .ant-checkbox-inner::after {
        width: 4px;
        height: 7px;
    }
    .pc-atc-toggle .ant-checkbox-disabled + span {
        color: var(--pc-timeline-disabled);
    }
    .pc-timeline-controls .ant-btn:hover:not(:disabled) {
        color: #4096ff;
        border-color: #4096ff;
    }
</style>
