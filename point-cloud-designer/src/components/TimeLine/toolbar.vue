<template>
    <div class="i-toolbar-container">
        <div class="bar-left">
            <span style="display: inline-block; padding-right: 10px; min-width: 60px">{{
                editor.lang('autoLoad')
            }}</span>
            <a-tooltip placement="top">
                <template #title>{{ editor.lang('autoLoad') }}</template>
                <span @keydown.capture="(e) => e.stopPropagation()">
                    <a-switch
                        ref="autoLoadSwitch"
                        :checked="config.autoLoad"
                        @change="onAutoLoadHandle"
                        style="margin-right: 10px"
                    />
                </span>
            </a-tooltip>
            <div v-show="disable" class="over-not-allowed"></div>
        </div>
        <div class="bar-center">
            <div style="width: 100%; text-align: center">
                <a-tooltip placement="top">
                    <template #title>{{
                        editor.lang('speedDown', {
                            n: state.playSpeed,
                        })
                    }}</template>
                    <a-button
                        :disabled="!canOperate()"
                        v-show="!isCheck()"
                        @click="onChangeSpeed(-1)"
                    >
                        <template #icon>
                            <i class="iconfont icon-zuo-fuzhi" />
                        </template>
                    </a-button>
                </a-tooltip>

                <a-tooltip placement="top">
                    <template #title>{{ editor.lang('replay') }}</template>
                    <a-button
                        :disabled="!canOperate()"
                        v-show="!isCheck()"
                        @click="() => onAction('Replay')"
                    >
                        <template #icon>
                            <i class="iconfont icon-chongxinbofang" />
                        </template>
                    </a-button>
                </a-tooltip>

                <a-tooltip placement="top">
                    <template #title>{{ editor.lang('pre') }}</template>
                    <a-button
                        :disabled="isPreDisabled"
                        @click="() => onAction('PreFrame')"
                        type="default"
                    >
                        <template #icon>
                            <i class="iconfont icon-shouqi" />
                        </template>
                    </a-button>
                </a-tooltip>
                <!-- @change="changeFrameIndex" -->
                <a-input-number
                    style="width: 80px"
                    :disabled="disable"
                    v-model:value="iState.frameIndex"
                    :precision="0"
                    @blur="() => changeFrameIndex('Input')"
                    @pressEnter="() => changeFrameIndex('Input')"
                    :min="1"
                    :max="total"
                    size="small"
                />
                <span class="i-span">/ {{ total }}</span>

                <a-tooltip placement="top">
                    <template #title>{{ editor.lang('next') }}</template>
                    <a-button
                        :disabled="isNextDisabled"
                        @click="() => onAction('NextFrame')"
                        type="default"
                    >
                        <template #icon>
                            <i class="iconfont icon-zhankai1" />
                        </template>
                    </a-button>
                </a-tooltip>

                <a-tooltip placement="top">
                    <template #title>{{
                        state.play
                            ? editor.lang('pause')
                            : editor.lang('play', { n: state.playSpeed })
                    }}</template>
                    <a-button
                        v-show="!isCheck()"
                        :disabled="!canOperate()"
                        @click="() => onAction(state.play ? 'Stop' : 'Play')"
                        type="default"
                    >
                        <template #icon>
                            <i class="iconfont icon-guaqi" v-if="state.play" />
                            <i class="iconfont icon-bofang" v-else />
                        </template>
                    </a-button>
                </a-tooltip>

                <a-tooltip placement="top">
                    <template #title>{{ editor.lang('speedUp', { n: state.playSpeed }) }}</template>
                    <a-button
                        :disabled="!canOperate()"
                        v-show="!isCheck()"
                        @click="onChangeSpeed(1)"
                    >
                        <template #icon>
                            <i class="iconfont icon-right-fuzhi" />
                        </template>
                    </a-button>
                </a-tooltip>

                <a-tooltip v-if="canEdit()" placement="top">
                    <template #title>关键帧之间线性插值</template>
                    <a-button :disabled="disable" @click="onInterpolate" style="margin-left: 6px">
                        插值
                    </a-button>
                </a-tooltip>
                <a-tooltip v-if="canEdit() || isQcMode()" placement="top">
                    <template #title>{{ $$('keyframe-title') }}</template>
                    <a-button
                        :disabled="disable || isQcMode() || !currentFrame"
                        class="timeline-action"
                        :class="{ 'timeline-action--active': isKeyframe }"
                        :aria-pressed="isKeyframe ? 'true' : 'false'"
                        @click="onToggleKeyframe"
                        style="margin-left: 6px"
                    >
                        <span
                            class="timeline-action__indicator"
                            :class="{ 'timeline-action__indicator--active': isKeyframe }"
                            aria-hidden="true"
                        >
                            <CheckOutlined v-if="isKeyframe" />
                        </span>
                        {{ $$('btn-keyframe') }}
                    </a-button>
                </a-tooltip>
                <a-tooltip v-if="canEdit() || isQcMode()" placement="top">
                    <template #title>{{
                        frameState.stackMode ? $$('stack-tip') : $$('btn-single')
                    }}</template>
                    <a-button
                        :disabled="disable"
                        class="timeline-action"
                        :class="{ 'timeline-action--active': frameState.stackMode }"
                        :aria-pressed="frameState.stackMode ? 'true' : 'false'"
                        @click="onToggleStack"
                        style="margin-left: 6px"
                    >
                        <span
                            class="timeline-action__indicator"
                            :class="{ 'timeline-action__indicator--active': frameState.stackMode }"
                            aria-hidden="true"
                        >
                            <CheckOutlined v-if="frameState.stackMode" />
                        </span>
                        <ApartmentOutlined />
                        {{ $$('btn-stack') }}
                    </a-button>
                </a-tooltip>
            </div>
        </div>
        <div class="bar-right" v-show="!isCheck()" v-if="canEdit()">
            <!-- object tracking -->
            <!-- <toolTipTrack v-if="isAnnotate()" :state="state" /> -->
            <!-- <div class="divide-line"> </div> -->

            <!-- <toolTipMerge v-if="!isGroup()" :state="state" @action="onTrackAction" /> -->

            <!-- <toolTipSplit v-if="!isGroup()" :state="state" @action="onTrackAction" /> -->

            <a-tooltip placement="top">
                <template #title>{{ editor.lang('delete') }}</template>
                <a-button @click="() => onTrackAction('Delete')">
                    <template #icon>
                        <i class="iconfont icon-shanchuicon" />
                    </template>
                </a-button>
            </a-tooltip>
            <div v-show="disable" class="over-not-allowed"></div>
        </div>
    </div>
</template>
<script lang="ts" setup>
    import * as _ from 'lodash';
    import { ref, computed, watch, reactive } from 'vue';

    import useUI from '../../hook/useUI';
    import { ITrackAction, IBottomState } from './useTimeLine';
    import * as headerLocale from '../Header/lang';
    import {
        ApartmentOutlined,
        CheckOutlined,
    } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import {
        reinterpolateTrack,
        isTrackKeyframeOnFrame,
        setObjectKeyframeOnFrame,
        resolveSelectedTrackId,
    } from '../../common/objectKeyframes';
    import { useSelectedTrackId } from '../../hook/useSelectedTrackId';
    import { Event } from 'pc-editor';
    import { getStackMode, setStackMode as persistStackMode } from '../../common/demoStore';
    import { setStackMode as applyStackMode } from '../../common/stackFrames';
    const props = defineProps<{
        state: IBottomState;
    }>();
    const { canEdit, isCheck, isQcMode, canOperate } = useUI();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(headerLocale);
    const config = editor.state.config;
    const iState = reactive({
        // autoLoad: false,
        frameIndex: editor.state.frameIndex + 1,
    });
    const frameState = reactive({
        stackMode: getStackMode(),
    });
    const currentFrame = computed(() => editor.state.frames[editor.state.frameIndex] as any);
    const selectedTrackId = useSelectedTrackId();
    const isKeyframe = computed(() => {
        if (!selectedTrackId.value) return false;
        return isTrackKeyframeOnFrame(editor, selectedTrackId.value, editor.state.frameIndex);
    });
    const autoLoadSwitch = ref<HTMLElement>();
    const emit = defineEmits(['onTrackAction', 'updateTrackLine']);

    watch(
        () => editor.state.frameIndex,
        () => {
            if (iState.frameIndex !== editor.state.frameIndex + 1)
                iState.frameIndex = editor.state.frameIndex + 1;
        },
        { immediate: true },
    );

    const isPreDisabled = computed(() => {
        return editor.state.frameIndex <= 0 || disable.value;
    });
    const isNextDisabled = computed(() => {
        return editor.state.frameIndex >= editor.state.frames.length - 1 || disable.value;
    });
    const total = computed(() => {
        return editor.state.frames.length;
    });

    type IBarAction =
        | 'AutoLoad'
        | 'Replay'
        | 'PreFrame'
        | 'NextFrame'
        | 'Play'
        | 'Stop'
        | 'Check';

    function onChangeSpeed(dir: 1 | -1) {
        const state = props.state;
        const scale = dir === 1 ? 2 : 0.5;
        state.playSpeed *= scale;
        state.playSpeed = Math.max(0.5, Math.min(4, state.playSpeed));
        editor.playManager.interval = Math.round(300 / state.playSpeed);
    }
    function onTrackAction(action: ITrackAction) {
        emit('onTrackAction', action);
    }
    function onAutoLoadHandle() {
        autoLoadSwitch.value?.blur();
        onAction('AutoLoad');
    }
    function onAction(action: IBarAction) {
        const { frames } = editor.state;
        switch (action) {
            case 'AutoLoad':
                editor.dataResource.setLoadMode(config.autoLoad ? 'near_2' : 'all');
                editor.dataResource.load();
                break;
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
            case 'Check':
                onCheck();
                break;
        }
    }

    function onCheck() {
        // editor.actionManager.execute('toggleShowCheckView');
    }

    function onInterpolate() {
        const trackId = resolveSelectedTrackId(editor);
        if (!trackId) {
            editor.showMsg('warning', '请先选中需要插值的轨迹对象');
            return;
        }
        const n = reinterpolateTrack(editor, trackId);
        if (n > 0) {
            editor.showMsg('success', `已重新插值 ${n} 帧`);
            emit('updateTrackLine');
        } else {
            editor.showMsg('warning', '未生成插值：请确保该对象至少有 2 个关键帧');
        }
    }

    function onToggleKeyframe() {
        const trackId = resolveSelectedTrackId(editor);
        if (!trackId) {
            editor.showMsg('warning', '请先选中一个对象');
            return;
        }

        const next = !isKeyframe.value;
        setObjectKeyframeOnFrame(editor, trackId, editor.state.frameIndex, next);
        editor.dispatchEvent({ type: Event.ANNOTATE_CHANGE } as any);
        editor.showMsg('success', next ? '已标记为关键帧' : '已取消关键帧');
    }

    async function onToggleStack() {
        frameState.stackMode = !frameState.stackMode;
        persistStackMode(frameState.stackMode);
        await applyStackMode(editor, frameState.stackMode);
        editor.showMsg('success', frameState.stackMode ? $$('stack-tip') : '已切换为单帧');
    }

    async function rePlay() {
        if (editor.playManager.playing) {
            editor.playManager.stop();
        }
        await editor.loadFrame(props.state.playStart, false);
        play();
    }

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

    const changeFrameIndex = _.debounce((method: 'Input' | 'Next' | 'Previous') => {
        const beforeIndex = editor.state.frameIndex;
        if (!iState.frameIndex) iState.frameIndex = 1;
        editor.loadFrame(iState.frameIndex - 1);
        // editor.reportManager.reportChangeFrame(method, beforeIndex + 1);
        // frameIndexChange(iState.frameIndex);
    }, 300);

    const disable = computed(() => {
        return !canOperate() || props.state.play;
    });
</script>
<style lang="less">
    .i-toolbar-container {
        display: flex;
        position: relative;
        align-items: center;
        overflow-x: auto;
        overflow-y: hidden;
        height: 32px;
        background-color: #1e1f22;
        white-space: nowrap;
        flex-direction: row;

        .iconfont {
            font-size: 14px;
        }

        .bar-left {
            display: flex;
            position: relative;
            align-items: center;
            height: 100%;
        }

        .bar-right {
            display: flex;
            position: relative;
            align-items: center;
            height: 100%;
        }

        .bar-center {
            display: flex;
            position: relative;
            align-items: center;
            height: 100%;
            flex: 1;
        }

        &::-webkit-scrollbar {
            // display: none;
            position: absolute;
            height: 2px;
        }

        .i-margin-right {
            margin-right: 1px;
        }

        .ant-input-number-handler-wrap {
            display: none;
        }

        .ant-input-number {
            margin-left: 2px;
        }

        .ant-input-number-input {
            background-color: white;
            text-align: center;
            color: black;
        }

        .empty-space {
            display: inline-block;
            width: 80px;
            height: 20px;
        }

        .divide-line {
            display: inline-block;
            margin: 0 10px;
            width: 1px;
            height: 20px;
            border-left: 1px solid white;
        }

        .ant-btn {
            border: none;
        }

        .timeline-action {
            height: 24px;
            padding: 0 9px;
            border: 1px solid #3c5874;
            border-radius: 6px;
            background: #172536;
            color: #dce8f5;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            font-weight: 600;
            transition: border-color 0.16s ease, background-color 0.16s ease,
                box-shadow 0.16s ease, color 0.16s ease;

            &:hover {
                border-color: #5aa9ff;
                background: #223d5c;
                color: #ffffff;
            }

            &.timeline-action--active {
                border-color: #8bdcff;
                background: #0f66c2;
                color: #ffffff;
                box-shadow: 0 0 0 1px rgba(139, 220, 255, 0.36),
                    0 0 10px rgba(24, 144, 255, 0.3);
            }

            &.timeline-action--active:hover {
                border-color: #b7ebff;
                background: #1677d2;
            }

            > .anticon {
                margin-left: 0;
                font-size: 14px;
            }
        }

        .timeline-action__indicator {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex: 0 0 14px;
            width: 14px;
            height: 14px;
            border: 1px solid #5f7894;
            border-radius: 3px;
            background: rgba(255, 255, 255, 0.06);
            color: transparent;

            .anticon {
                font-size: 10px;
            }
        }

        .timeline-action__indicator--active {
            border-color: #d9f7ff;
            background: #e6f7ff;
            color: #0f66c2;
            box-shadow: inset 0 0 0 1px rgba(15, 102, 194, 0.16);
        }

        .i-span {
            display: inline-block;
            user-select: none;
            margin: 0 4px;
        }

        .item {
            display: inline-block;
            margin-left: 10px;
            cursor: pointer;

            &.icon {
                margin-right: 5px;
                margin-left: 8px;
            }
        }
    }

    .frame-setting {
        width: 220px;

        .wrap {
            margin-top: 10px;
            padding-right: 4px;
            padding-left: 6px;
        }

        .title {
            font-size: 14px;
            text-align: center;
            line-height: 32px;
        }

        .title1 {
            font-size: 12px;
            text-align: left;
            // padding-bottom: 8px;
            line-height: 32px;
        }

        .title2 {
            display: flex;
            font-size: 12px;
            color: white;
            line-height: 32px;

            .ant-input-number-input {
                text-align: center;
            }

            > label {
                display: inline-block;
                padding: 0 8px 0 0;
                min-width: 70px;
                text-align: left;
                line-height: 32px;
            }
        }
    }
</style>
