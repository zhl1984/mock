<template>
    <div class="pc-flow">
        <div v-if="nonKeyframeTip" class="pc-flow__tip">{{ nonKeyframeTip }}</div>
        <div class="pc-flow__left">
            <HeaderActionIcon
                :title="$$('btn-close')"
                :label="$$('btn-close')"
                :disabled="blocking"
                @click="onClose"
            >
                <template #icon><CloseOutlined /></template>
            </HeaderActionIcon>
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
            </template>
            <div v-if="isQcMode" class="qc-mode-badge">{{ $$('qc-mode-badge') }}</div>
            <TaskTypeSelector
                v-if="demoMode"
                :model-value="taskType"
                :disabled="blocking"
                @change="onSwitchTaskType"
            />
            <div v-else-if="taskName" class="task-header-info" :title="taskName">
                <span class="task-header-name">{{ taskName }}</span>
            </div>
            <HeaderPerformance />
        </div>
        <div class="pc-flow__center">
            <ClipNavigator
                v-if="demoClipVisible"
                :clip-index="clipIndex"
                :total="clipTotal"
                :disabled="blocking"
                :prev-title="navPrevLabel"
                :next-title="navNextLabel"
                :prev-label="navPrevLabel"
                :next-label="navNextLabel"
                :current-nav-label="navCurrentLabel"
                @pre="onPrevClip"
                @next="onNextClip"
            />
            <QcCommentButton
                v-if="isQcMode"
                class="qc-header-btn"
                :label="$$('btn-qc-comment')"
                :disabled="blocking || !clipId"
                @click="openClipComment"
            />
            <QcCommentButton
                v-if="isQcMode"
                class="qc-header-btn"
                :label="$$('btn-qc-history')"
                :primary="false"
                :disabled="blocking"
                @click="historyVisible = true"
            />
            <QcCommentButton
                v-if="!isQcMode && hasComments"
                class="qc-header-btn"
                :label="$$('btn-view-qc')"
                :primary="false"
                :disabled="blocking"
                @click="historyVisible = true"
            />
            <FrameNavigator
                v-if="!state.isSeriesFrame && state.frames.length > 0"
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
            <HeaderStatusPill
                :label="qualitySummary"
                :title="$$('quality-title')"
                tone="info"
            />
            <HeaderStatusPill v-if="!isQcMode" :label="saveStatus" :tone="saveStatusTone" dot />
            <HeaderActionIcon
                v-if="!isQcMode"
                :title="$$('btn-submit')"
                :label="$$('btn-submit')"
                :disabled="blocking"
                @click="onValidate"
            >
                <template #icon><CheckCircleOutlined /></template>
            </HeaderActionIcon>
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

        <QcCommentModal
            v-model:visible="clipModalVisible"
            :title="$$('qc-clip-modal-title')"
            :subtitle="$$('qc-clip-modal-sub')"
            :placeholder="$$('qc-comment-placeholder')"
            @submit="onClipCommentSubmit"
        />
        <QcCommentHistory
            v-model:visible="historyVisible"
            :title="$$('qc-history-title')"
            :list="comments"
        />
    </div>
</template>

<script setup lang="ts">
    import {
        CheckCircleOutlined,
        CloseOutlined,
        FullscreenExitOutlined,
        FullscreenOutlined,
        QuestionCircleOutlined,
        RedoOutlined,
        UndoOutlined,
    } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import useHeader from './useHeader';
    import useFlow from '../../hook/useFlow';
    import { onMounted, ref, watch, computed } from 'vue';
    import FrameNavigator from './components/FrameNavigator.vue';
    import ClipNavigator from './components/ClipNavigator.vue';
    import HeaderActionIcon from './components/HeaderActionIcon.vue';
    import HeaderPerformance from './components/HeaderPerformance.vue';
    import HeaderStatusPill from './components/HeaderStatusPill.vue';
    import QcCommentButton from '../Qc/QcCommentButton.vue';
    import QcCommentModal from '../Qc/QcCommentModal.vue';
    import QcCommentHistory from '../Qc/QcCommentHistory.vue';
    import useQcComments from '../Qc/useQcComments';
    import TaskTypeSelector from './components/TaskTypeSelector.vue';
    import type { QcCommentNature } from '../../common/qcComments';

    let {
        $$,
        onFullScreen,
        iState,
        blocking,
        dataIndex,
        onIndexChange,
        onHelp,
        onIndexBlur,
        onUndo,
        onRedo,
        onPre,
        onNext,
        onPrevClip,
        onNextClip,
        onClose,
        onValidate,
        onCommitSample,
        onSubmit,
        onSwitchTaskType,
        canUndo,
        canRedo,
        saveStatus,
        saveStatusTone,
        qualitySummary,
        frameSortNo,
        frameTotal,
        nonKeyframeTip,
        demoClipVisible,
        clipIndex,
        clipTotal,
        taskName,
        taskType,
        navPrevLabel,
        navNextLabel,
        navCurrentLabel,
    } = useHeader();
    let { init } = useFlow();
    let editor = useInjectEditor();
    let { state, bsState } = editor;
    const demoMode = computed(
        () => !!(bsState as any).demoMode || bsState.recordId === 'demo-record',
    );

    const { isQcMode, clipId, comments, hasComments, submitComment, refresh } = useQcComments();
    const clipModalVisible = ref(false);
    const historyVisible = ref(false);

    // Multi-source watch: compare each value. Do NOT watch `() => [a, b]` — a new array
    // every run always looks "changed" and can recurse with stamp-based refresh.
    watch([clipId, () => (editor.bsState as any).demoClipIndex], () => refresh());

    function openClipComment() {
        clipModalVisible.value = true;
    }

    function onClipCommentSubmit(payload: { content: string; nature: QcCommentNature }) {
        const ok = submitComment(
            { scope: 'clip', clipId: clipId.value },
            payload.content,
            payload.nature,
        );
        if (ok) editor.showMsg('success', $$('qc-comment-ok'));
    }

    onMounted(() => {
        init();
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

        .task-header-info {
            min-width: 0;
            max-width: 220px;
            border-radius: 7px;
            height: 30px;
            padding: 0 10px;
            background: #101827;
            border: 1px solid #1f3552;
            display: flex;
            align-items: center;

            .task-header-name {
                font-size: 14px;
                line-height: 18px;
                color: #c7d3e4;
                max-width: 170px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .task-header-icon {
                margin-left: 8px;
                color: #6f7d91;
                cursor: pointer;
            }
        }

        .qc-mode-badge {
            height: 30px;
            padding: 0 10px;
            border-radius: 7px;
            background: rgba(196, 92, 38, 0.2);
            border: 1px solid #c45c26;
            color: #ffb48a;
            font-size: 12px;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            white-space: nowrap;
        }

        .qc-header-btn {
            flex-shrink: 0;
        }
    }
</style>
