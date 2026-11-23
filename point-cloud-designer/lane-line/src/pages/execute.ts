import { IAction, IPageHandler } from '../type';
import { useInjectEditor } from '../state';
import modes from '../config/mode';
import useTool from '../hook/useTool';
import { Box } from 'pc-render';
import * as api from '../api';
// import BSError from '../common/BSError';

export function execute(): IPageHandler {
    let editor = useInjectEditor();

    let {
        loadClasses,
        loadRecord,
        loadUserInfo,
        loadDataSetInfo,
        loadModels,
        loadDateSetClassification,
    } = useTool();

    // datasetId=30093&dataId=352734&type=readOnly

    function isTaskSortNoEntry() {
        let { query } = editor.bsState;
        return Boolean(query.taskId && query.sortNo);
    }

    async function init() {
        let { state, bsState } = editor;
        if (!bsState.query.recordId && !isTaskSortNoEntry()) {
            editor.showMsg('error', editor.lang('invalid-query'));
            return;
        }

        // set mode
        editor.setMode(modes.execute);

        editor.showLoading(true);
        try {
            if (isTaskSortNoEntry()) {
                await loadTaskFrameBySortNo();
            } else {
                // get data list by record id
                await loadRecord();
            }
            await loadUserInfo();
            await loadDataSetInfo();
            await Promise.all([
                // load dataset Classification
                loadDateSetClassification(),
                // load class
                loadClasses(),
                // load model
                loadModels(),
            ]);
            if (state.isSeriesFrame) {
                await editor.loadManager.loadAllObjects();
                // await editor.loadManager.loadAllClassification();
            }
            // load first data
            await editor.loadFrame(0, false);
            await editor.syncAnnotationTaskFrameStart();
            await focusObject();
        } catch (error: any) {
            editor.handleErr(error, editor.lang('load-error'));
        }

        editor.showLoading(false);
        if (bsState.query.type === 'modelRun') {
            editor.dataManager.pollDataModelResult();
        }
    }

    async function loadTaskFrameBySortNo() {
        let { query } = editor.bsState;
        let frameInfo = await api.getAnnotationTaskFrameBySortNo(query.taskId, query.sortNo);
        if (!frameInfo) throw new Error(`task frame not found: taskId=${query.taskId}, sortNo=${query.sortNo}`);
        editor.applyAnnotationTaskFrame(frameInfo);
    }

    async function focusObject() {
        let objectId = editor.bsState.query.focus;
        if (objectId) {
            let findObject:any;
            const frame = editor.state.frames.find(frame=>{
                const objects = editor.dataManager.getFrameObject(frame.id);
                findObject = objects?.find(o=>o.uuid==objectId);
                return !!findObject;
            })
            if(frame&&findObject){
                await editor.loadFrame(editor.getFrameIndex(frame.id))
                editor.selectByTrackId(findObject.userData.trackId);
                let selection = editor.pc.selection;
                let object3D = selection.find((item) => item instanceof Box) as Box;
                object3D && editor.focusObject(object3D);
            }

        }
    }

    function onAction(action: IAction) {
        switch (action) {
            case 'save':
                editor.saveObject();
                break;
        }
    }

    return {
        init,
        onAction,
    };
}
