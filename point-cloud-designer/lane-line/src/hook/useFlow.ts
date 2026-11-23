import * as pageHandler from '../pages';
import { useInjectEditor } from '../state';
import { setToken } from '../api/base';
import Event from '../config/event';

import useQuery from './useQuery';
import useToken from './useToken';

export type IHandlerType = keyof typeof pageHandler;

export default function UseFlow() {
    let editor = useInjectEditor();
    let { bsState } = editor;
    let query = useQuery();
    let token = useToken();

    let mode = getMode(query);
    let handler = pageHandler[mode]();

    async function init() {
        iniQuery();

        // Demo mode: no token / API required
        if (mode === 'demo') {
            initFlowEvent();
            handleUnload();
            await handler.init();
            return;
        }

        if (!token) {
            editor.showMsg('error', editor.lang('not-login'));
            return;
        }
        setToken(token);

        initFlowEvent();
        handleUnload();

        await handler.init();
    }

    function handleUnload() {
        window.addEventListener('beforeunload', (event: Event) => {
            console.log('beforeunload');
            if (editor.needSave()) {
                event.preventDefault();
                // @ts-ignore
                event.returnValue = editor.lang('msg-not-save');
            }
        });
    }

    function initFlowEvent() {
        editor.addEventListener(Event.FLOW_ACTION, (data) => {
            handler.onAction(data.data);
        });
    }

    function iniQuery() {
        Object.assign(bsState.query, query || {});
        bsState.query.sortNo =
            bsState.query.sortNo || bsState.query.sortno || bsState.query.sort_no || '';
        bsState.query.totalFrameCount =
            bsState.query.totalFrameCount ||
            bsState.query.frameTotal ||
            bsState.query.total ||
            bsState.query.totalCount ||
            '';
        bsState.recordId = (query.recordId as string) || '';
        bsState.datasetId = (query.datasetId as string) || '';
    }

    return {
        init,
    };
}

function getMode(query: Record<string, any>): IHandlerType {
    // Default to demo workbench for car-demo cold start
    if (!query.type || query.type === 'demo') {
        return 'demo';
    }
    if (query.type === 'readOnly') {
        return 'view';
    }
    if (query.type === 'execute') {
        return 'execute';
    }
    return 'demo';
}
