<template>
    <ToolMenuList :title="$$('copy_title')">
        <button
            class="tool-menu-list__item"
            :disabled="!canCopyPrev"
            @click="copyToPrevious"
        >
            <LeftOutlined />
            <span>{{ $$('copy_prev') }}</span>
        </button>
        <button
            class="tool-menu-list__item"
            :disabled="!canCopyNext"
            @click="copyToNext"
        >
            <RightOutlined />
            <span>{{ $$('copy_next') }}</span>
        </button>
    </ToolMenuList>
</template>

<script setup lang="ts">
    import { computed } from 'vue';
    import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import ToolMenuList from './ToolMenuList.vue';
    import * as locale from './lang';
    import * as api from '../../api';

    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const state = editor.state;

    const canCopyPrev = computed(() => {
        if (editor.isAnnotationTaskEntry()) {
            return state.modeConfig.actions.copyBackWard && editor.getFrameSortNo() > 1;
        }
        return state.modeConfig.actions.copyBackWard && state.frameIndex > 0;
    });
    const canCopyNext = computed(() => {
        if (editor.isAnnotationTaskEntry()) {
            return state.modeConfig.actions.copyForward && editor.getFrameSortNo() < editor.getFrameTotal();
        }
        return state.modeConfig.actions.copyForward && state.frameIndex < state.frames.length - 1;
    });

    async function saveSourceFrame() {
        let frame = state.frames[state.frameIndex];
        if (!frame?.needSave) return true;

        let saved = await editor.saveObject([frame]);
        if (!saved) editor.showMsg('error', $$('copy_save_failed'));
        return saved;
    }

    async function prepareTaskTargetFrame(direction: 'prev' | 'next') {
        if (!editor.isAnnotationTaskEntry()) return true;

        let taskId = editor.getAnnotationTaskId();
        let sourceFrame = state.frames[state.frameIndex];
        let targetSortNo = editor.getFrameSortNo(sourceFrame) + (direction === 'next' ? 1 : -1);
        let taskFrame = await api.getAnnotationTaskFrameBySortNo(taskId, targetSortNo);
        if (!taskFrame) {
            editor.showMsg('warning', direction === 'next' ? $$('copy_no_next') : $$('copy_no_prev'));
            return false;
        }

        let resolvedTaskFrame = taskFrame;
        let targetFrame =
            state.frames.find((frame) => `${frame.id}` === `${resolvedTaskFrame.dataId}`) ||
            editor.buildAnnotationTaskFrame(resolvedTaskFrame);
        let frames = direction === 'next' ? [sourceFrame, targetFrame] : [targetFrame, sourceFrame];

        editor.setFrames(frames);
        state.frameIndex = direction === 'next' ? 0 : 1;
        return true;
    }

    async function unlockSourceFrame() {
        if (!editor.isAnnotationTaskEntry()) return true;

        try {
            await editor.unlockCurrentRecord();
            return true;
        } catch (error) {
            console.warn('unlock source frame before copy failed', error);
            editor.showMsg('error', $$('copy_save_failed'));
            return false;
        }
    }

    async function syncTargetTaskFrame() {
        if (!editor.isAnnotationTaskEntry()) return;
        await editor.syncAnnotationTaskFrameStart(state.frames[state.frameIndex]);
    }

    async function copyToPrevious() {
        if (!canCopyPrev.value) {
            editor.showMsg('warning', $$('copy_no_prev'));
            return;
        }
        if (!(await saveSourceFrame())) return;
        if (!(await prepareTaskTargetFrame('prev'))) return;
        if (!(await unlockSourceFrame())) return;
        await editor.dataManager.copyBackWard();
        await syncTargetTaskFrame();
    }

    async function copyToNext() {
        if (!canCopyNext.value) {
            editor.showMsg('warning', $$('copy_no_next'));
            return;
        }
        if (!(await saveSourceFrame())) return;
        if (!(await prepareTaskTargetFrame('next'))) return;
        if (!(await unlockSourceFrame())) return;
        await editor.dataManager.copyForward();
        await syncTargetTaskFrame();
    }
</script>
