export interface IUser {
    id: string;
    name?: string;
    loginName?: string;
    nickname: string;
    email?: string;
    status?: string;
    username?: string;
}

export interface IBSState {
    /** 与编辑器权限同步的工作模式，供旧演示流程兼容读取。 */
    qcMode?: boolean;
    sampleSubmitted?: boolean;
    sampleReviewDecision?: 'pass' | 'reject' | null;
    query: Record<string, string>;
    // flow
    saving: boolean;
    saveFailed: boolean;
    drafting: boolean;
    validing: boolean;
    submitting: boolean;
    modifying: boolean;
    recordId: string;
    // dataset info
    datasetId: string;
    datasetName: string;
    datasetType: string;
    seriesFrameId?: string;
    //
    user: IUser;
}

export type IAction = 'save' | 'close';

export interface IOption {
    label: string;
    value: string;
}

export interface IPageHandler {
    init: () => void;
    onAction: (e: IAction) => void;
}
