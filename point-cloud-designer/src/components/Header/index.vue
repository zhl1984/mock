<template>
    <div class="pc-flow">
        <div v-if="nonKeyframeTip" class="pc-flow__tip">{{ nonKeyframeTip }}</div>
        <div class="pc-flow__left">
            <HeaderStatusPill :label="saveStatus" :tone="saveStatusTone" dot />
            <span class="pc-flow__divider" aria-hidden="true"></span>
            <span class="pc-flow__mode" :class="modeClass">
                <span class="pc-flow__mode-dot" aria-hidden="true"></span>
                {{ modeLabel }}
            </span>
            <span class="pc-flow__divider" aria-hidden="true"></span>
            <time class="pc-flow__elapsed" :aria-label="$$('elapsed-time')">
                {{ elapsedTimeText }}
            </time>
        </div>
        <div class="pc-flow__center">
            <ClipNavigator
                v-if="demoClipVisible"
                :clip-index="clipIndex"
                :total="clipTotal"
                :disabled="blocking || qcBusy"
                :prev-label="$$('sample-prev')"
                :next-label="$$('sample-next')"
                :current-label="$$('sample-current')"
                @change="onClipIndexChange"
            />
            <FrameNavigator
                v-if="!demoClipVisible && !state.isSeriesFrame && state.frames.length > 0"
                :frame-index="frameSortNo - 1"
                :total="frameTotal"
                :value="dataIndex"
                :disabled="blocking"
                :prev-title="$$('frame-prev')"
                :next-title="$$('frame-next')"
                @pre="onPre"
                @next="onNext"
                @change="onIndexChange"
                @blur="onIndexBlur"
            />
        </div>
        <div class="pc-flow__right">
            <template v-if="!isQcMode">
                <HeaderActionIcon
                    :title="$$('btn-undo')"
                    :disabled="blocking || !canUndo"
                    @click="onUndo"
                >
                    <template #icon><UndoOutlined /></template>
                </HeaderActionIcon>
                <HeaderActionIcon
                    :title="$$('btn-redo')"
                    :disabled="blocking || !canRedo"
                    @click="onRedo"
                >
                    <template #icon><RedoOutlined /></template>
                </HeaderActionIcon>
                <HeaderActionIcon
                    :title="$$('btn-save')"
                    :disabled="blocking || !currentFrame"
                    :loading="bsState.saving"
                    @click="onSave"
                >
                    <template #icon><SaveOutlined /></template>
                </HeaderActionIcon>
                <HeaderActionIcon
                    :title="$$('btn-commit')"
                    :disabled="blocking || !currentFrame"
                    :loading="bsState.submitting"
                    @click="onCommitSample"
                >
                    <template #icon><SendOutlined /></template>
                </HeaderActionIcon>
            </template>
            <template v-else>
                <HeaderActionIcon
                    :title="qc$('reject')"
                    :aria-label="qc$('reject')"
                    :disabled="blocking || qcBusy || !currentFrame"
                    @click="handleReject"
                >
                    <template #icon><RollbackOutlined /></template>
                </HeaderActionIcon>
                <HeaderActionIcon
                    :title="qc$('approve')"
                    :aria-label="qc$('approve')"
                    :disabled="blocking || qcBusy || !currentFrame"
                    @click="handleReviewSubmit"
                >
                    <template #icon><CheckCircleOutlined /></template>
                </HeaderActionIcon>
            </template>
            <HeaderActionIcon :title="$$('btn-shortcut')" :disabled="blocking" @click="onHelp">
                <template #icon><QuestionCircleOutlined /></template>
            </HeaderActionIcon>
            <HeaderActionIcon
                :title="iState.fullScreen ? $$('btn-full-exit') : $$('btn-full')"
                :active="iState.fullScreen"
                @click="onFullScreen"
            >
                <template #icon>
                    <FullscreenExitOutlined v-if="iState.fullScreen" />
                    <FullscreenOutlined v-else />
                </template>
            </HeaderActionIcon>
        </div>
        <a-modal
            :visible="rejectVisible"
            :title="qc$('rejectTitle')"
            :ok-text="qc$('confirmReject')"
            :cancel-text="qc$('cancel')"
            :confirm-loading="qcBusy"
            :cancel-button-props="{ disabled: qcBusy }"
            :closable="!qcBusy"
            :mask-closable="!qcBusy"
            :keyboard="!qcBusy"
            :width="480"
            wrapClassName="designer-modal qc-comment-modal"
            centered
            @ok="handleRejectConfirm"
            @cancel="handleRejectClose"
        >
            <template #closeIcon><CloseCircleOutlined /></template>
            {{ qc$('rejectMessage') }}
        </a-modal>
    </div>
</template>

<script setup lang="ts">
    import { guardPointCloudSubmission } from '../Operation/usePointCloudValidation';
    import {
        CloseCircleOutlined,
        FullscreenExitOutlined,
        FullscreenOutlined,
        QuestionCircleOutlined,
        RedoOutlined,
        SaveOutlined,
        SendOutlined,
        UndoOutlined,
        RollbackOutlined,
        CheckCircleOutlined,
    } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import useHeader from './useHeader';
    import useFlow from '../../hook/useFlow';
    import { onMounted, onUnmounted, ref, computed, watch } from 'vue';
    import FrameNavigator from './components/FrameNavigator.vue';
    import ClipNavigator from './components/ClipNavigator.vue';
    import HeaderActionIcon from './components/HeaderActionIcon.vue';
    import HeaderStatusPill from './components/HeaderStatusPill.vue';
    import useQcComments from '../Qc/useQcComments';
    import * as qcLocale from '../Qc/lang';

    let {
        $$,
        onFullScreen,
        iState,
        blocking,
        dataIndex,
        onIndexChange,
        onHelp,
        onIndexBlur,
        onSave,
        onUndo,
        onRedo,
        onPre,
        onNext,
        onClipIndexChange,
        onCommitSample,
        currentFrame,
        canUndo,
        canRedo,
        saveStatus,
        saveStatusTone,
        frameSortNo,
        frameTotal,
        nonKeyframeTip,
        demoClipVisible,
        clipIndex,
        clipTotal,
    } = useHeader();
    let { init } = useFlow();
    let editor = useInjectEditor();
    let { state, bsState } = editor;
    const { isQcMode, busy: qcBusy, clipId, finishReview } = useQcComments();
    const qc$ = editor.bindLocale(qcLocale);
    const rejectVisible = ref(false);

    /** 驳回前仅二次确认，忙碌期间不重复打开。 */
    function handleReject() {
        if (!blocking.value && !qcBusy.value) rejectVisible.value = true;
    }

    /** 保存期间不能关闭，取消确认不会修改审核记录。 */
    function handleRejectClose() {
        if (!qcBusy.value) rejectVisible.value = false;
    }

    /** 无需填写内容即可确认；保存失败保留弹窗以便重试。 */
    async function handleRejectConfirm() {
        if (!rejectVisible.value || blocking.value || qcBusy.value) return;
        if (await finishReview('reject')) {
            rejectVisible.value = false;
            editor.showMsg('warning', qc$('rejected'));
        }
    }

    /** 提交当前审核结论，保留当前样本并将本轮批注归入历史。 */
    async function handleReviewSubmit() {
        if (!(await guardPointCloudSubmission(editor))) return;
        if (await finishReview('pass')) editor.showMsg('success', qc$('passed'));
    }

    // 切换样本或退出质检模式时关闭未确认弹窗。
    watch([clipId, isQcMode], () => {
        rejectVisible.value = false;
    });
    const modeLabel = computed(() => $$(isQcMode.value ? 'qc-mode-badge' : 'annotate-mode'));
    // 模式圆点独立于保存状态配色，质检使用紫色区分。
    const modeClass = computed(() => (isQcMode.value ? 'pc-flow__mode--qc' : ''));
    const elapsedSeconds = ref(0);
    let elapsedStartedAt = 0;
    let elapsedTimer: number | undefined;
    // 与 2D 一致：分钟允许超过 59，不在切换样本时重新计时。
    const elapsedTimeText = computed(() => {
        const minutes = Math.floor(elapsedSeconds.value / 60);
        const seconds = elapsedSeconds.value % 60;
        return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    });
    /** 按真实经过时间累计本次作业时长，避免后台页面定时器降频丢失秒数。 */
    function updateElapsedTime() {
        elapsedSeconds.value = Math.max(0, Math.floor((Date.now() - elapsedStartedAt) / 1000));
    }

    onMounted(() => {
        elapsedStartedAt = Date.now();
        updateElapsedTime();
        elapsedTimer = window.setInterval(updateElapsedTime, 1000);
        init();
    });

    onUnmounted(() => {
        // 顶部卸载后不再继续更新本次作业计时。
        if (elapsedTimer !== undefined) window.clearInterval(elapsedTimer);
    });
</script>

<style lang="less">
    .pc-flow {
        height: 100%;
        min-width: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        padding: 0 14px;
        background: #0b1220;
        border-bottom: 1px solid #1d2b42;
        color: #dce6f5;

        .pc-flow__left,
        .pc-flow__right {
            position: absolute;
            top: 0;
            bottom: 0;
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        .pc-flow__left {
            left: 14px;
            max-width: calc(50% - 130px);
        }

        .pc-flow__center {
            position: relative;
            z-index: 3;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            min-width: 220px;
            flex-shrink: 0;
        }

        .pc-flow__left,
        .pc-flow__right {
            z-index: 1;
        }

        .pc-flow__right {
            right: 14px;
            max-width: calc(50% - 130px);
            justify-content: flex-end;
        }

        .pc-flow__tip {
            position: absolute;
            left: 50%;
            bottom: -22px;
            z-index: 2;
            transform: translateX(-50%);
            padding: 2px 10px;
            border-radius: 4px;
            background: rgba(28, 42, 64, 0.92);
            border: 1px solid #2a4060;
            color: #9eb4d0;
            font-size: 12px;
            white-space: nowrap;
            pointer-events: none;
        }

        .pc-flow__divider {
            width: 1px;
            height: 20px;
            flex-shrink: 0;
            margin: 0 2px;
            background: var(--pc-header-divider, #20314a);
        }

        .pc-flow__mode {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            color: var(--pc-header-text, #b7c4d7);
            font-size: 12px;
            line-height: 30px;
            white-space: nowrap;
        }

        .pc-flow__mode-dot {
            width: 7px;
            height: 7px;
            flex-shrink: 0;
            border-radius: 50%;
            background: var(--pc-header-mode-dot, #1668dc);
            box-shadow: 0 0 7px var(--pc-header-mode-glow, rgba(22, 104, 220, 0.7));
        }

        .pc-flow__mode--qc {
            --pc-header-mode-dot: #9254de;
            --pc-header-mode-glow: rgba(146, 84, 222, 0.7);
        }

        .pc-flow__elapsed {
            min-width: 52px;
            color: var(--pc-header-text, #b7c4d7);
            font-size: 14px;
            font-variant-numeric: tabular-nums;
            line-height: 30px;
            text-align: center;
            white-space: nowrap;
        }

        .qc-header-btn {
            flex-shrink: 0;
        }
    }
</style>
