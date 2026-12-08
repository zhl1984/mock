import { guardPointCloudSubmission } from '../Operation/usePointCloudValidation';
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useInjectEditor } from '../../state';
import { Event, IFrame, StatusType } from 'pc-editor';
import * as _ from 'lodash';
import * as api from '../../api';
import * as locale from './lang';
import screenFull from 'screenfull';
import { SideRenderView } from 'pc-render';
import { getStackMode, setStackMode as persistStackMode } from '../../common/demoStore';
import { setStackMode } from '../../common/stackFrames';
import { persistFrameFlags } from '../../common/frameFlags';
import MockBusinessManager from '../../common/MockBusinessManager';
import { switchDemoClip } from '../../common/switchDemoClip';
import { getTaskProfile, type DemoTaskType } from '../../common/taskProfile';
import { switchDemoTaskType } from '../../common/switchDemoTaskType';

export default function useHeader() {
    let editor = useInjectEditor();
    let $$ = editor.bindLocale(locale);
    let { state, bsState } = editor;
    let editorState = editor.state;
    let dataIndex = ref(state.frameIndex + 1);
    let updateStamp = ref(0);
    let autosaveTimer: number | undefined;
    let iState = reactive({
        fullScreen: false,
        dataName: '',
        stackMode: getStackMode(),
    });
    watch(
        () => state.frameIndex,
        () => {
            let nextSortNo = editor.getFrameSortNo();
            if (dataIndex.value !== nextSortNo) dataIndex.value = nextSortNo;
            updateName();
            refreshHeaderState();
        },
    );
    watch(
        [
            () => (bsState as any).demoMode,
            () => (bsState as any).demoClipIndex,
            () => (bsState as any).demoClipCount,
            () => (bsState as any).demoClipName,
            () => bsState.recordId,
        ],
        () => refreshHeaderState(),
    );

    function refreshHeaderState() {
        updateStamp.value += 1;
    }

    onMounted(() => {
        editor.addEventListener(Event.RESOURCE_LOAD_COMPLETE, updateName);
        editor.addEventListener(Event.ANNOTATE_ADD, refreshHeaderState);
        editor.addEventListener(Event.ANNOTATE_REMOVE, refreshHeaderState);
        editor.addEventListener(Event.ANNOTATE_CHANGE, refreshHeaderState);
        editor.addEventListener(Event.ANNOTATE_LOAD, refreshHeaderState);
        editor.cmdManager.addEventListener(Event.UNDO, refreshHeaderState);
        editor.cmdManager.addEventListener(Event.REDO, refreshHeaderState);
        editor.cmdManager.addEventListener(Event.RESET, refreshHeaderState);
        autosaveTimer = window.setInterval(autoSaveCurrentFrame, 2 * 60 * 1000);
    });

    onUnmounted(() => {
        editor.removeEventListener(Event.RESOURCE_LOAD_COMPLETE, updateName);
        editor.removeEventListener(Event.ANNOTATE_ADD, refreshHeaderState);
        editor.removeEventListener(Event.ANNOTATE_REMOVE, refreshHeaderState);
        editor.removeEventListener(Event.ANNOTATE_CHANGE, refreshHeaderState);
        editor.removeEventListener(Event.ANNOTATE_LOAD, refreshHeaderState);
        editor.cmdManager.removeEventListener(Event.UNDO, refreshHeaderState);
        editor.cmdManager.removeEventListener(Event.REDO, refreshHeaderState);
        editor.cmdManager.removeEventListener(Event.RESET, refreshHeaderState);
        if (autosaveTimer) window.clearInterval(autosaveTimer);
    });

    let currentFrame = computed(() => {
        let { frameIndex, frames } = editor.state;
        return frames[frameIndex];
    });
    let frameSortNo = computed(() => editor.getFrameSortNo());
    let frameTotal = computed(() => editor.getFrameTotal());

    let demoClipVisible = computed(() => {
        updateStamp.value;
        const bm = editor.businessManager as MockBusinessManager;
        const clipCount = Math.max(
            Number((bsState as any).demoClipCount || 0),
            Number(bm?.clips?.length || 0),
            Number(bm?.clipCount || 0),
        );
        const isDemo =
            !!(bsState as any).demoMode ||
            bsState.recordId === 'demo-record' ||
            !!bm?.clips?.length;
        // 与2D一致：单样本仍展示序号和前后按钮，由导航组件处理首尾禁用。
        return isDemo && clipCount > 0;
    });

    let taskType = computed(() => {
        updateStamp.value;
        return ((bsState as any).demoTaskType || 'SEQUENCE_4D') as DemoTaskType;
    });

    let taskProfile = computed(() => getTaskProfile(taskType.value));
    let navPrevLabel = computed(() => taskProfile.value.prevNavLabel);
    let navNextLabel = computed(() => taskProfile.value.nextNavLabel);

    let clipIndex = computed(() => {
        updateStamp.value;
        const bm = editor.businessManager as MockBusinessManager;
        return Number((bsState as any).demoClipIndex ?? bm?.clipIndex ?? 0);
    });

    let clipTotal = computed(() => {
        updateStamp.value;
        const bm = editor.businessManager as MockBusinessManager;
        return Number((bsState as any).demoClipCount ?? bm?.clipCount ?? 0);
    });

    let taskName = computed(() => {
        updateStamp.value;
        return taskProfile.value.label;
    });

    async function onSwitchTaskType(nextType: DemoTaskType) {
        if (nextType === taskType.value) return;
        await switchDemoTaskType(editor, nextType);
        dataIndex.value = editor.getFrameSortNo();
        refreshHeaderState();
    }

    let isKeyframe = computed(() => {
        updateStamp.value;
        return !!(currentFrame.value as any)?.isKeyframe;
    });

    let nonKeyframeTip = computed(() => {
        updateStamp.value;
        let frame = currentFrame.value as any;
        if (!frame || frame.isKeyframe) return '';
        return $$('keyframe-tip');
    });

    let onIndexChange = _.debounce(async (value?: number | string) => {
        if (value !== undefined) dataIndex.value = Number(value);
        console.log('change', dataIndex.value);
        if (dataIndex.value && dataIndex.value - 1 >= 0) {
            await loadFrameWithSave(dataIndex.value - 1);
        }
    }, 200);

    function onIndexBlur() {
        if (!dataIndex.value) dataIndex.value = editor.getFrameSortNo();
    }
    async function onFullScreen() {
        if (iState.fullScreen) {
            await screenFull.exit();
        } else {
            await screenFull.request();
        }
        iState.fullScreen = !iState.fullScreen;
        setTimeout(() => {
            editor.pc.renderViews.forEach((view) => {
                if (view instanceof SideRenderView) view.fitObject();
                view.render();
            });
        }, 400);
    }

    let updateName = () => {
        if (!currentFrame.value) return;
        const { id } = currentFrame.value;
        iState.dataName = editor.dataResource.dataMap[id]?.name || '';
    };
    async function onSave() {
        if (bsState.sampleSubmitted || bsState.qcMode) return;
        await saveCurrentFrameIfNeeded(undefined, true);
    }

    function onUndo() {
        editor.actionManager.execute('undo');
        refreshHeaderState();
    }

    function onRedo() {
        editor.actionManager.execute('redo');
        refreshHeaderState();
    }

    async function onPre() {
        await loadFrameWithSave(editor.getFrameSortNo() - 2);
    }
    async function onNext() {
        await loadFrameWithSave(editor.getFrameSortNo());
    }

    /** Commit a validated sample number and restore the current value if switching fails. */
    async function onClipIndexChange(value: number | string | null) {
        // 防止回车后失焦或连续点击在保存/加载期间再次发起切换。
        if (blocking.value) return;
        const bm = editor.businessManager as MockBusinessManager;
        const targetIndex = Number(value) - 1;
        if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= bm.clipCount) {
            refreshHeaderState();
            return;
        }
        if (targetIndex === bm.clipIndex) return;

        const switched = await switchDemoClip(editor, targetIndex);
        dataIndex.value = editor.getFrameSortNo();
        if (switched) refreshHeaderState();
    }

    async function onClose() {
        let saved = await saveCurrentFrameIfNeeded($$('save-close-failed'));
        if (!saved) {
            return;
        }

        if ((bsState as any).demoMode || bsState.recordId === 'demo-record') {
            editor.showMsg('success', 'Demo 模式：标注已保存到本地');
            return;
        }
        await unlockData();
    }

    function onToggleKeyframe(e: { target?: EventTarget | null }) {
        let frame = currentFrame.value as any;
        if (!frame) return;
        const checked = !!(e.target as HTMLInputElement)?.checked;
        frame.isKeyframe = checked;
        frame.needSave = true;
        persistFrameFlags(editor);
        refreshHeaderState();
        editor.showMsg('success', checked ? '已标记为关键帧' : '已取消关键帧');
    }

    async function onToggleStack() {
        iState.stackMode = !iState.stackMode;
        persistStackMode(iState.stackMode);
        await setStackMode(editor, iState.stackMode);
        editor.showMsg('success', iState.stackMode ? $$('stack-tip') : '已切换为单帧');
    }

    async function saveCurrentFrameIfNeeded(failedMessage?: string, force?: boolean) {
        let frame = currentFrame.value;
        if (!frame || (!force && !frame.needSave)) return true;

        let saved = await editor.saveObject([frame], force);
        refreshHeaderState();
        if (!saved) {
            editor.showMsg('error', failedMessage || $$('save-failed'));
            return false;
        }
        return true;
    }

    async function autoSaveCurrentFrame() {
        let frame = currentFrame.value;
        if (!frame?.needSave || bsState.saving) return;

        await editor.saveObject([frame]);
        refreshHeaderState();
    }

    function getAnnotationTaskId() {
        return editor.getAnnotationTaskId();
    }

    type FrameTarget = {
        index: number;
        taskFrame?: api.IAnnotationTaskFrameLocator;
    };

    async function resolveFrameIndexBySortNo(targetIndex: number) {
        if (targetIndex < 0) return null;

        let taskId = getAnnotationTaskId();
        if (!taskId) {
            if (targetIndex > state.frames.length - 1) return null;
            return { index: targetIndex };
        }

        let sortNo = targetIndex + 1;
        if (sortNo > editor.getFrameTotal()) return null;
        try {
            let taskFrame = await api.getAnnotationTaskFrameBySortNo(taskId, sortNo);
            if (!taskFrame) return null;

            let frameDataId = taskFrame.dataId;
            let localIndex = state.frames.findIndex((frame) => `${frame.id}` === `${frameDataId}`);
            return {
                index: localIndex >= 0 ? localIndex : 0,
                taskFrame,
            };
        } catch (error) {
            console.warn('get annotation task frame by sortNo failed', error);
        }

        return null;
    }

    function applyFrameTarget(target: FrameTarget) {
        if (!target.taskFrame) return target.index;

        let taskFrame = target.taskFrame;
        let frameDataId = taskFrame.dataId;
        let localIndex = state.frames.findIndex((frame) => `${frame.id}` === `${frameDataId}`);
        if (localIndex >= 0) {
            Object.assign(state.frames[localIndex] as any, {
                sortNo: taskFrame.sortNo,
                totalFrameCount: taskFrame.totalFrameCount,
                frameNo: taskFrame.frameNo,
            });
            return localIndex;
        }

        editor.applyAnnotationTaskFrame(taskFrame);
        return 0;
    }

    async function syncTaskFrameState(frame?: IFrame) {
        let taskId = getAnnotationTaskId();
        if (!taskId || !frame) return;

        try {
            await editor.syncAnnotationTaskFrameStart(frame);
        } catch (error) {
            console.warn('sync annotation task frame state failed', error);
        }
    }

    async function loadFrameWithSave(targetIndex: number) {
        let currentTargetIndex = getAnnotationTaskId()
            ? editor.getFrameSortNo() - 1
            : state.frameIndex;
        if (targetIndex === currentTargetIndex) {
            dataIndex.value = editor.getFrameSortNo();
            return true;
        }

        let target = await resolveFrameIndexBySortNo(targetIndex);
        if (target === null) {
            dataIndex.value = editor.getFrameSortNo();
            return false;
        }

        let saved = await saveCurrentFrameIfNeeded($$('save-switch-failed'));
        if (!saved) {
            dataIndex.value = editor.getFrameSortNo();
            return false;
        }

        let unlocked = await unlockCurrentRecord();
        if (!unlocked) {
            dataIndex.value = editor.getFrameSortNo();
            return false;
        }

        let resolvedIndex = applyFrameTarget(target);
        await editor.loadFrame(resolvedIndex);
        dataIndex.value = editor.getFrameSortNo();
        await syncTaskFrameState(state.frames[state.frameIndex]);
        refreshHeaderState();
        return true;
    }

    async function unlockData() {
        let unlocked = await unlockCurrentRecord();
        if (unlocked) {
            closeTab();
        }
    }

    async function unlockCurrentRecord() {
        try {
            await editor.unlockCurrentRecord();
            return true;
        } catch (error) {
            console.warn('unlock current record failed', error);
            editor.showMsg('error', '解锁当前帧失败，已取消操作');
            return false;
        }
    }

    function closeTab() {
        let win = window.open('about:blank', '_self');
        win && win.close();
    }

    let blocking = computed(() => {
        return (
            bsState.saving ||
            bsState.validing ||
            bsState.submitting ||
            bsState.modifying ||
            editorState.status === StatusType.Loading ||
            editorState.status === StatusType.Create ||
            editorState.status === StatusType.Play
        );
    });

    let canUndo = computed(() => {
        updateStamp.value;
        return editor.cmdManager.index >= 0 && editor.cmdManager.cmds.length > 0;
    });

    let canRedo = computed(() => {
        updateStamp.value;
        return (
            editor.cmdManager.cmds.length > 0 &&
            editor.cmdManager.index < editor.cmdManager.cmds.length - 1
        );
    });

    let saveStatus = computed(() => {
        if (bsState.qcMode && bsState.sampleReviewDecision) return bsState.sampleReviewDecision === 'pass' ? '已通过' : '已驳回';
        if (!bsState.qcMode && bsState.sampleSubmitted) return '已提交';
        updateStamp.value;
        let frame = currentFrame.value;
        let frameSaveStatus = editor.getFrameSaveStatus(frame);
        if (bsState.saving) return $$('status-saving');
        if (frameSaveStatus === 'failed') return $$('status-save-failed');
        if (frameSaveStatus === 'unsaved') return $$('status-unsaved');
        return $$('status-saved');
    });

    let saveStatusTone = computed(() => {
        if (bsState.qcMode ? bsState.sampleReviewDecision : bsState.sampleSubmitted) return 'info';
        updateStamp.value;
        let frame = currentFrame.value;
        let frameSaveStatus = editor.getFrameSaveStatus(frame);
        if (bsState.saving) return 'info';
        if (frameSaveStatus === 'failed') return 'danger';
        if (frameSaveStatus === 'unsaved') return 'warning';
        return 'success';
    });

    function hasLowConfidence(userData: Record<string, any>) {
        let classValues = userData.classValues || userData.attrs || [];
        let confidence = userData.modelConfidence ?? userData.confidence;

        if (typeof confidence === 'number' && confidence >= 0 && confidence < 0.5) return true;

        if (Array.isArray(classValues)) {
            return classValues.some((item) => {
                let name = `${item.name || item.key || item.label || ''}`.toLowerCase();
                let value = `${item.value || item.label || ''}`.toLowerCase();
                return name.includes('confidence') && ['low', '低', '低置信'].includes(value);
            });
        }

        return false;
    }

    let qualitySummary = computed(() => {
        updateStamp.value;
        let frame = currentFrame.value;
        let objects = frame ? editor.dataManager.getFrameObject(frame.id) || [] : [];
        let lowConfidence = 0;

        objects.forEach((object: any) => {
            let userData = object.userData || {};
            if (hasLowConfidence(userData)) lowConfidence += 1;
        });

        return $$('quality-summary', {
            total: objects.length,
            lowConfidence,
        });
    });

    /** 打开中文快捷键说明，关闭沿用现有弹窗状态恢复流程。 */
    function onHelp() {
        editor.showModal('ModelHelp', { title: $$('help-title'), width: 1000 }).catch(() => {});
    }

    async function onToggleValid() {
        let { frameIndex, frames } = editor.state;
        let frame = frames[frameIndex];

        bsState.validing = true;
        try {
            if (frame.dataStatus === 'INVALID') {
                await api.validData(frame.id);
                frame.dataStatus = 'VALID';
            } else {
                await api.invalidData(frame.id);
                frame.dataStatus = 'INVALID';
            }
        } catch (error: any) {
            editor.handleErr(error, 'Operation Error');
        }
        bsState.validing = false;
    }

    async function onToggleSkip() {
        let { frameIndex, frames } = editor.state;
        // frame.skipped = !frame.skipped;
        await editor.saveObject([frames[frameIndex]]);
        if (frameIndex < frames.length - 1) {
            await editor.loadFrame(frameIndex + 1);
        } else {
            editor.showMsg('warning', 'This is last data');
        }
    }
    async function onValidate() {
        if ((bsState as any).demoMode || bsState.recordId === 'demo-record') {
            bsState.submitting = true;
            try {
                await editor.validateDemo();
            } finally {
                bsState.submitting = false;
                refreshHeaderState();
            }
            return;
        }
        await onSubmit();
    }

    async function onCommitSample() {
        if (!(await guardPointCloudSubmission(editor))) return;
        if ((bsState as any).demoMode || bsState.recordId === 'demo-record') {
            bsState.submitting = true;
            try {
                await editor.commitSample();
                dataIndex.value = editor.getFrameSortNo();
            } finally {
                bsState.submitting = false;
                refreshHeaderState();
            }
            return;
        }
        await onSubmit();
    }

    async function onSubmit() {
        if (!(await guardPointCloudSubmission(editor))) return;
        // Demo: local validation + local save
        if ((bsState as any).demoMode || bsState.recordId === 'demo-record') {
            bsState.submitting = true;
            try {
                await editor.submitDemo();
            } finally {
                bsState.submitting = false;
                refreshHeaderState();
            }
            return;
        }

        let { frameIndex, frames, isSeriesFrame } = editor.state;
        let frame = frames[frameIndex];

        let objects = editor.dataManager.getFrameObject(frame.id) || [];
        if (isSeriesFrame) {
            objects = [];
            frames.forEach((f) => {
                const objs = editor.dataManager.getFrameObject(f.id) || [];
                objects.push(...objs);
            });
        }
        let continueFlag = true;
        if (frame.dataStatus === 'VALID' && objects.length === 0) {
            await editor
                .showConfirm({
                    title: 'Tip',
                    subTitle:
                        "you don't have any annotation yet, are you sure you want to submit this data? If you can't annotate this data, you'd better mark this data as invalid. Cancel/ submit anyway",
                })
                .then(async () => {
                    // await onToggleValid();
                })
                .catch(() => {
                    continueFlag = false;
                });
        }

        if (!continueFlag) return;

        // if (frame.skipped) return;
        bsState.submitting = true;
        try {
            if (isSeriesFrame) {
                let saved = await editor.saveObject(frames, true);
                if (!saved) return;
                // await updateDataStatus(frames);
                await unlockData();
                return;
            } else {
                let saved = await editor.saveObject([frame], true);
                if (!saved) return;
                await updateDataStatus([frame]);
            }

            editor.showMsg('success', 'Submit Success');
        } catch (error: any) {
            editor.handleErr(error, 'Operation Error');
        } finally {
            bsState.submitting = false;
        }

        // not last frame
        if (frameIndex !== frames.length - 1) {
            editor.loadFrame(frameIndex + 1);
        } else {
            // last frame
            let next = nextNotAnnotate();
            if (next < 0) {
                editor
                    .showConfirm({
                        title: 'Well Done!',
                        subTitle: 'You have finish all the annotation!',
                        okText: 'Close and release those data',
                        centered: true,
                    })
                    .then(() => {
                        unlockData();
                    })
                    .catch(() => {});
            } else {
                editor.loadFrame(next);
            }
        }
    }

    async function updateDataStatus(frames: IFrame[]) {
        let statusMap = await api.getDataStatus(frames.map((e) => e.id));
        frames.forEach((frame) => {
            if (statusMap[frame.id]) {
                let status = statusMap[frame.id];
                frame.dataStatus = status.status || 'VALID';
                frame.annotationStatus = status.annotationStatus || 'NOT_ANNOTATED';
            }
        });
    }

    function nextNotAnnotate() {
        let { frames } = editor.state;

        let frame = frames.find((e) => {
            return e.annotationStatus === 'NOT_ANNOTATED';
        });
        if (frame) return editor.getFrameIndex(frame.id);
        return -1;
    }

    async function onModify() {
        let { bsState } = editor;
        let frame = editor.getCurrentFrame();
        let config = {
            dataIds: [frame.id],
            operateItemType: 'SINGLE_DATA',
            datasetId: bsState.datasetId,
        };

        if (editor.state.isSeriesFrame) {
            config.dataIds = [bsState.seriesFrameId ?? ''];
            config.operateItemType = 'SCENE';
        }

        bsState.modifying = true;
        try {
            let recordInfo = await api.getLockRecord(bsState.datasetId);
            if (recordInfo.data && recordInfo.data.recordId) {
                editor.showMsg('warning', 'You have 1 data occupied');
                bsState.modifying = false;
                return;
            }

            let data = await api.annotateData(config);
            if (data.code === 'OK' && data.data) {
                let recordId = data.data;
                let host = location.host || location.hostname;
                let pathname = location.pathname;
                let protocol = location.protocol;
                location.href = `${protocol}//${host + pathname}?recordId=${recordId}`;
            } else {
                editor.showMsg('warning', data.message || `Operation Failed`);
            }
        } catch (error: any) {
            editor.handleErr(error, 'Operation Failed');
        }
        bsState.modifying = false;
    }

    return {
        $$,
        iState,
        currentFrame,
        frameSortNo,
        frameTotal,
        blocking,
        dataIndex,
        onIndexChange,
        onFullScreen,
        onHelp,
        onIndexBlur,
        onSave,
        onUndo,
        onRedo,
        onPre,
        onNext,
        onClipIndexChange,
        onClose,
        onToggleValid,
        onToggleSkip,
        onSubmit,
        onModify,
        onToggleStack,
        onToggleKeyframe,
        canUndo,
        canRedo,
        saveStatus,
        saveStatusTone,
        qualitySummary,
        isKeyframe,
        nonKeyframeTip,
        demoClipVisible,
        clipIndex,
        clipTotal,
        navPrevLabel,
        navNextLabel,
        taskName,
        taskType,
        onSwitchTaskType,
        onValidate,
        onCommitSample,
    };
}
