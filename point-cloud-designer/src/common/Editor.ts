import { Editor as BaseEditor, IFrame, SourceType } from 'pc-editor';
import { IBSState } from '../type';
import { getDefault } from '../state';
import { utils, AttrType, IClassificationAttr, IUserData } from 'pc-editor';
import * as api from '../api';
import MockBusinessManager from './MockBusinessManager';
import DataManager from './DataManager';
import { saveLocalAnnotations } from './demoStore';
import { validateBeforeSubmit } from './submitValidation';
import { applyStackFrames } from './stackFrames';
import { applyRoiVisualization } from './roi';
import { Event } from 'pc-editor';
import { Box } from 'pc-render';
import { promoteInterpolatedIfEdited } from './objectKeyframes';
import { advancePendingClip, updateSampleProgress } from './switchDemoClip';

export default class Editor extends BaseEditor {
    businessManager: MockBusinessManager;
    dataManager: DataManager;
    private frameSaveStatusMap = new Map<string, 'saved' | 'unsaved' | 'failed'>();
    bsState: IBSState = getDefault();
    constructor() {
        super();

        this.businessManager = new MockBusinessManager(this);
        this.dataManager = new DataManager(this);
        this.addEventListener(Event.ANNOTATE_CHANGE, this.onAnnotateChangeForKeyframe);
        this.addEventListener(Event.FRAME_CHANGE, this.refreshStackOverlay);
        this.addEventListener(Event.ANNOTATE_LOAD, this.refreshStackOverlay);
        this.addEventListener(Event.ANNOTATE_SELECT, this.refreshStackOverlay);
        this.addEventListener(Event.ANNOTATE_CHANGE, this.refreshStackOverlay);
        this.addEventListener(Event.ANNOTATE_TRANSFORM_CHANGE, this.refreshStackOverlay);
    }

    /** Refresh after frame objects finish loading, or their centers/labels change. */
    private refreshStackOverlay = () => {
        if (!(this.state.config as { stackMode?: boolean }).stackMode) return;
        applyStackFrames(this).catch((e) => console.warn('stack overlay failed', e));
    };

    /** 显式关键帧命令及其撤销恢复不属于对象编辑，避免取消标记后又被自动提升。 */
    private onAnnotateChangeForKeyframe = (event: {
        data?: { datas?: IUserData | IUserData[] };
    }) => {
        if (!this.state.isSeriesFrame) return;
        const datas = event.data?.datas;
        const updates = Array.isArray(datas) ? datas : datas ? [datas] : [];
        if (updates.length && updates.every((data) => 'annotateSource' in data)) return;
        const selected = this.pc.selection.filter((o) => o instanceof Box) as Box[];
        selected.forEach((box) => promoteInterpolatedIfEdited(box));
    };

    needSave(frames?: IFrame[]) {
        frames = frames || this.state.frames;
        let needSaveData = frames.filter((e) => e.needSave);
        return needSaveData.length > 0;
    }

    getFrameSaveStatus(frame?: IFrame) {
        frame = frame || this.getCurrentFrame();
        if (!frame) return 'unsaved';

        let status = this.frameSaveStatusMap.get(`${frame.id}`);
        if (status === 'failed') return status;
        if (frame.needSave) return 'unsaved';
        if (status) return status;

        return frame.annotationStatus === 'ANNOTATED' ? 'saved' : 'unsaved';
    }

    markFrameSaved(frames: IFrame[]) {
        frames.forEach((frame) => {
            this.frameSaveStatusMap.set(`${frame.id}`, 'saved');
            frame.annotationStatus = 'ANNOTATED';
        });
    }

    markFrameSaveFailed(frames: IFrame[]) {
        frames.forEach((frame) => {
            this.frameSaveStatusMap.set(`${frame.id}`, 'failed');
        });
    }

    getAnnotationTaskId() {
        return this.bsState.query.taskId || '';
    }

    isAnnotationTaskEntry() {
        return Boolean(this.getAnnotationTaskId() && this.bsState.query.sortNo);
    }

    getFrameSortNo(frame?: IFrame) {
        frame = frame || this.getCurrentFrame();
        let sortNo = (frame as any)?.sortNo;
        if (sortNo !== undefined && sortNo !== null && `${sortNo}` !== '') {
            return Number(sortNo);
        }
        return this.state.frames.findIndex((item) => item.id === frame?.id) + 1;
    }

    getFrameTotal() {
        let total = this.bsState.query.totalFrameCount || this.bsState.query.frameTotal;
        let totalNumber = Number(total);
        if (Number.isFinite(totalNumber) && totalNumber > 0) return totalNumber;

        let frame = this.getCurrentFrame();
        let frameTotal = Number((frame as any)?.totalFrameCount);
        if (Number.isFinite(frameTotal) && frameTotal > 0) return frameTotal;

        return this.state.frames.length;
    }

    buildAnnotationTaskFrame(frameInfo: api.IAnnotationTaskFrameLocator) {
        let sortNo = (frameInfo as any).sortNo ?? (frameInfo as any).sortno ?? (frameInfo as any).sort_no;
        let totalFrameCount =
            (frameInfo as any).totalFrameCount ??
            (frameInfo as any).frameTotal ??
            (frameInfo as any).total ??
            (frameInfo as any).totalCount;
        let frame: IFrame = {
            id: `${frameInfo.dataId}`,
            datasetId: `${frameInfo.datasetId}`,
            teamId: '',
            pointsUrl: '',
            queryTime: '',
            loadState: '',
            needSave: false,
            classifications: [],
            dataStatus: (frameInfo as any).dataStatus || 'VALID',
            annotationStatus: (frameInfo as any).annotationStatus || 'NOT_ANNOTATED',
            skipped: false,
        };

        Object.assign(frame as any, {
            frameNo: frameInfo.frameNo,
            sortNo,
            totalFrameCount,
        });

        return frame;
    }

    syncAnnotationTaskFrameQuery(frame?: IFrame) {
        frame = frame || this.getCurrentFrame();
        if (!frame) return;

        let sortNo = (frame as any).sortNo;
        let totalFrameCount = (frame as any).totalFrameCount;
        this.bsState.datasetId = `${frame.datasetId}`;
        this.bsState.query.dataId = `${frame.id}`;
        this.bsState.query.datasetId = `${frame.datasetId}`;
        this.bsState.query.frameNo = (frame as any).frameNo || this.bsState.query.frameNo || '';
        if (sortNo !== undefined && sortNo !== null) this.bsState.query.sortNo = `${sortNo}`;
        if (totalFrameCount !== undefined && totalFrameCount !== null) {
            this.bsState.query.totalFrameCount = `${totalFrameCount}`;
            this.bsState.query.frameTotal = `${totalFrameCount}`;
        }
    }

    applyAnnotationTaskFrame(frameInfo: api.IAnnotationTaskFrameLocator) {
        let frame = this.buildAnnotationTaskFrame(frameInfo);

        this.setFrames([frame]);
        this.state.frameIndex = -1;
        this.syncAnnotationTaskFrameQuery(frame);
    }

    async syncAnnotationTaskFrameStart(frame?: IFrame) {
        let taskId = this.getAnnotationTaskId();
        frame = frame || this.getCurrentFrame();
        if (!taskId || !frame) return;

        this.syncAnnotationTaskFrameQuery(frame);

        let datasetId = frame.datasetId || this.bsState.datasetId || this.bsState.query.datasetId;
        let lockResult = await api.annotateData({
            datasetId,
            dataIds: [frame.id],
            operateItemType: 'SINGLE_DATA',
        });
        let recordInfo = lockResult?.data;
        let recordId =
            recordInfo && typeof recordInfo === 'object'
                ? recordInfo.recordId ?? recordInfo.id
                : recordInfo;
        if (recordId !== undefined && recordId !== null && `${recordId}` !== '') {
            this.bsState.recordId = `${recordId}`;
        } else {
            throw new Error('annotation lock recordId is empty');
        }

        await api.startAnnotationTaskFrame(taskId, frame.id);
        await api.updateAnnotationTaskCurrentFrame(taskId, frame.id);
    }

    buildFrameSaveInfo(dataMeta: IFrame) {
        let annotates = this.dataManager.getFrameObject(dataMeta.id) || [];

        let data = utils.convertAnnotate2Object(annotates, this);
        let infos = [] as any[];
        let dataAnnotations = [] as any[];
        data.forEach((e) => {
            let classConfig = this.getClassType(e.classId || e.classType || '');
            let objectV2 = utils.translateToObjectV2(e, classConfig);
            infos.push({
                id: e.uuid || undefined,
                frontId: e.frontId,
                classId: classConfig?.id,
                source: e.modelRun ? 'MODEL' : 'ARTIFICIAL',
                sourceId: e.sourceId,
                sourceType: e.sourceType,
                classAttributes: objectV2,
            });
        });

        dataMeta.classifications.forEach((classification) => {
            let values = utils.classificationToSave(classification);
            dataAnnotations.push({
                classificationId: classification.id,
                classificationAttributes: {
                    id: classification.id,
                    values: values,
                },
            });
        });

        return {
            dataId: dataMeta.id,
            objects: infos,
            dataAnnotations: dataAnnotations,
        };
    }

    async saveObject(frames?: IFrame[], force?: boolean): Promise<boolean> {
        let { bsState } = this;
        if (bsState.saving) return false;

        frames = frames || this.state.frames;
        if (!force && !this.needSave(frames)) return true;

        const savingFrames = frames.filter((e) => force || e.needSave);
        if (savingFrames.length === 0) return true;

        bsState.saving = true;
        bsState.saveFailed = false;
        try {
            const payload = this.businessManager.syncAnnotationsFromEditor();
            saveLocalAnnotations(payload);
            savingFrames.forEach((e) => {
                e.needSave = false;
            });
            this.markFrameSaved(savingFrames);
            this.showMsg('success', '已保存到本地 (localStorage)');
            bsState.saveFailed = false;
            return true;
        } catch (e: any) {
            console.error(e);
            this.showMsg('error', this.lang('save-error'));
            this.markFrameSaveFailed(savingFrames);
            bsState.saveFailed = true;
            return false;
        } finally {
            bsState.saving = false;
        }
    }

    async validateDemo() {
        const messageOption = { persistent: true, closable: true, maxLength: 300 } as const;
        const issues = validateBeforeSubmit(this);
        if (issues.length > 0) {
            const lines = issues.slice(0, 8).map((e, i) => `${i + 1}. ${e}`).join('\n');
            const more = issues.length > 8 ? `\n...共 ${issues.length} 项` : '';
            this.showMsg('error', `检验未通过：\n${lines}${more}`, messageOption);
            return false;
        }
        const ok = await this.saveObject(this.state.frames, true);
        if (ok) this.showMsg('success', '检验通过，已保存当前标注', messageOption);
        return ok;
    }

    /** @deprecated use validateDemo */
    async submitDemo() {
        return this.validateDemo();
    }

    async commitSample() {
        if (this.bsState.sampleSubmitted || this.bsState.qcMode) return false;
        const saved = await this.saveObject(this.state.frames, true);
        if (!saved) return false;
        try {
            await updateSampleProgress(this, { submitted: true });
        } catch (error) {
            this.handleErr(error, '提交失败');
            return false;
        }
        this.showMsg('success', '已提交');
        await advancePendingClip(this, false);
        return true;
    }

    setPointCloudData(data: any, ground: number, intensityRange?: [number, number]) {
        super.setPointCloudData(data, ground, intensityRange);
        applyRoiVisualization(this);
        // FRAME_CHANGE refreshes overlays after both resources and annotations are ready.
    }

    async unlockCurrentRecord() {
        // Demo: no remote unlock
        if ((this.bsState as any).demoMode || this.bsState.recordId === 'demo-record') {
            return true;
        }
        let recordId = this.bsState.recordId;
        if (this.state.modeConfig?.name === 'view' || !recordId) return true;

        await api.unlockRecord(recordId);
        if (this.bsState.recordId === recordId) {
            this.bsState.recordId = '';
        }
        return true;
    }

    async submitTaskFramesAfterSave(dataInfos: { dataId: string }[]) {
        let taskId = this.getAnnotationTaskId();
        if (!taskId) return;

        let failed = false;
        await Promise.all(
            dataInfos.map(async (info) => {
                try {
                    await api.submitAnnotationTaskFrame(taskId, info.dataId);
                } catch (error) {
                    console.warn('submit annotation task frame failed', error);
                    failed = true;
                }
            }),
        );
        if (failed) this.showMsg('warning', '标注已保存，帧提交状态同步失败');
    }

    updateBackId(keyMap: Record<string, Record<string, string>>) {
        Object.keys(keyMap).forEach((dataId) => {
            let dataKeyMap = keyMap[dataId];
            let annotates = this.dataManager.getFrameObject(dataId) || [];
            annotates.forEach((annotate: any) => {
                let frontId = annotate.uuid;
                let backId = dataKeyMap[frontId];
                if (!backId) return;
                annotate.userData.backId = backId;
                // annotate.uuid = backId;
            });
        });
    }
    async getResultSources(frame?: IFrame) {
        let { state } = this;
        frame = frame || this.getCurrentFrame();
        if (!frame) return;
        if ((this.bsState as any).demoMode || this.bsState.recordId === 'demo-record') {
            frame.sources = [
                {
                    name: '人工标注',
                    sourceId: state.config.withoutTaskId,
                    sourceType: SourceType.DATA_FLOW,
                },
            ];
            this.setSources(frame.sources);
            return;
        }
        if (!frame.sources) {
            let sources = await api.getResultSources(frame.id);
            sources.unshift({
                name: 'Without Task',
                sourceId: state.config.withoutTaskId,
                sourceType: SourceType.DATA_FLOW,
            });
            frame.sources = sources;
        }
        this.setSources(frame.sources);

        // let sourceMap = {};
        // sources.forEach((e) => {
        //     sourceMap[e.sourceId] = true;
        // });
        // state.sourceFilters = [state.config.withoutTaskId];
        // state.sources = sources;
    }
}
