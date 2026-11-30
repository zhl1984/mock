import { computed, ref, shallowRef, watch } from 'vue';
import { StatusType } from 'pc-editor';
import { useInjectEditor } from '../../state';
import {
    createQcComment,
    formatQcNatureLabel,
    formatQcTargetLabel,
    formatQcTime,
    loadQcComments,
    qcCommentsStorageKey,
    resolveQcCommentNature,
    QC_REVIEWER_NAME,
    upsertQcComment,
    type IQcComment,
    type IQcCommentTarget,
    type QcCommentNature,
} from '../../common/qcComments';
import { createQcCommentSamples } from '../../common/qcCommentSamples';
import {
    readPointCloudQcMock,
    savePointCloudQcMock,
    readPointCloudQcHistoryMock,
} from '../../../../src/api/point-cloud-qc-mock';
import { isPointCloudQcHistory } from '../../../../src/api/point-cloud-qc-history';
import type Editor from '../../common/Editor';
import * as qcLocale from './lang';

/** 所有批注入口共享列表和请求状态，避免多个挂载面板重复读写。 */
function createCommentState() {
    return {
        lists: shallowRef<Record<string, IQcComment[]>>({}),
        pending: new Map<string, Promise<void>>(),
        saving: ref(false),
        failures: shallowRef<Record<string, boolean>>({}),
        selectedCommentId: ref(''),
        openCommentsRequest: ref(0),
        reviews: shallowRef<Record<string, string>>({}),
        histories: shallowRef<Record<string, IQcComment[]>>({}),
    };
}
const stores = new WeakMap<Editor, ReturnType<typeof createCommentState>>();

export default function useQcComments() {
    const editor = useInjectEditor();
    const qc$ = editor.bindLocale(qcLocale);
    let store = stores.get(editor);
    if (!store) {
        store = createCommentState();
        stores.set(editor, store);
    }
    const shared = store;
    const datasetKey = computed(() => editor.businessManager.datasetKey);
    const clipId = computed(() => editor.bsState.seriesFrameId || '');
    const key = computed(() => `${datasetKey.value}:${clipId.value}`);
    const isQcMode = computed(() => editor.state.modeConfig?.name === 'qc');
    const reviewEditable = computed(() => isQcMode.value && !editor.bsState.sampleReviewDecision);
    const comments = computed(() => shared.lists.value[key.value] || []);
    // 保护的两轮样例通过独立历史读取，不混入本轮可编辑草稿。
    const historyComments = computed(() => shared.histories.value[key.value] || []);
    const hasComments = computed(() => comments.value.length > 0);
    const failed = computed(() => !!shared.failures.value[key.value]);
    const loading = computed(
        () => !!clipId.value && !(key.value in shared.lists.value) && !failed.value,
    );
    const busy = computed(
        () =>
            shared.saving.value ||
            loading.value ||
            editor.bsState.saving ||
            editor.bsState.submitting ||
            editor.state.status !== StatusType.Default,
    );
    const activeReviewId = computed(() => shared.reviews.value[key.value] || '');

    /** 帧列表就绪后初始化当前样本；并发入口共用请求，旧样本响应不覆盖新样本。 */
    async function refresh(): Promise<void> {
        const dataset = datasetKey.value;
        const clip = clipId.value;
        const recordKey = key.value;
        const frames = [...editor.state.frames];
        if (!clip || !frames.length || recordKey in shared.lists.value) return;
        const existing = shared.pending.get(recordKey);
        if (existing) return existing;
        const request = (async () => {
            try {
                shared.failures.value = { ...shared.failures.value, [recordKey]: false };
                const snapshot = await editor.businessManager.getFrameObject(frames);
                // 旧键仅作为迁移种子读取，后续新增/删除均通过统一异步业务 API。
                const legacy = localStorage.getItem(qcCommentsStorageKey(dataset, clip));
                const seed =
                    legacy !== null
                        ? loadQcComments(dataset, clip)
                        : createQcCommentSamples(
                              clip,
                              frames,
                              snapshot.objectsMap,
                              (id) =>
                                  editor.getClassType(id)?.label ||
                                  editor.getClassType(id)?.name ||
                                  id,
                          );
                const list = await readPointCloudQcMock(dataset, clip, seed);
                const histories = await readPointCloudQcHistoryMock(dataset, clip);
                shared.histories.value = { ...shared.histories.value, [recordKey]: histories };
                shared.lists.value = {
                    ...shared.lists.value,
                    [recordKey]: list.filter((comment) => !isPointCloudQcHistory(comment)),
                };
            } catch (error) {
                shared.failures.value = { ...shared.failures.value, [recordKey]: true };
                editor.handleErr(error, qc$('loadFailed'));
            } finally {
                shared.pending.delete(recordKey);
            }
        })();
        shared.pending.set(recordKey, request);
        return request;
    }
    watch(
        [clipId, () => editor.state.frames],
        () => {
            void refresh();
        },
        { immediate: true, flush: 'post' },
    );

    /** 写入成功才替换共享列表；失败保留表单和旧列表，便于重试。 */
    async function persist(list: IQcComment[], decision?: 'pass' | 'reject'): Promise<boolean> {
        if (busy.value || failed.value) return false;
        const recordKey = key.value;
        shared.saving.value = true;
        try {
            await savePointCloudQcMock(datasetKey.value, clipId.value, list, decision);
            shared.lists.value = { ...shared.lists.value, [recordKey]: list };
            return true;
        } catch (error) {
            editor.handleErr(error, qc$('saveFailed'));
            return false;
        } finally {
            shared.saving.value = false;
        }
    }

    /** 同一轮审核的同一帧/对象只更新一条，历史审核卡片不被覆盖。 */
    async function submitComment(
        target: IQcCommentTarget,
        content: string,
        nature?: QcCommentNature,
    ): Promise<IQcComment | null> {
        if (
            !reviewEditable.value ||
            !content.trim() ||
            !clipId.value ||
            target.clipId !== clipId.value ||
            busy.value
        )
            return null;
        const recordKey = key.value;
        const reviewId =
            shared.reviews.value[key.value] ||
            `review-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const comment = createQcComment(target, content, {
            reviewerName: QC_REVIEWER_NAME,
            nature,
            reviewId,
        });
        const list = upsertQcComment(comments.value, comment);
        if (!(await persist(list))) return null;
        shared.reviews.value = { ...shared.reviews.value, [recordKey]: reviewId };
        shared.selectedCommentId.value = list[0].id;
        // 打开右侧审核页签，保留画布选择和属性面板位置。
        shared.openCommentsRequest.value += 1;
        return list[0];
    }

    /** 质检模式可以删除批注；标注模式只有只读查看权限。 */
    async function removeComment(id: string): Promise<boolean> {
        if (!reviewEditable.value || busy.value) return false;
        // 历史卡片只读，不能通过非列表入口删除已结束的审核。
        const comment = comments.value.find((item) => item.id === id);
        if (!comment || comment.reviewId !== activeReviewId.value) return false;
        const next = comments.value.filter((comment) => comment.id !== id);
        if (next.length === comments.value.length) return false;
        return persist(next);
    }

    /** 保存当前样本的审核结论；成功后才结束本轮，失败保留编辑上下文。 */
    async function finishReview(decision: 'pass' | 'reject'): Promise<boolean> {
        if (!reviewEditable.value || busy.value || !clipId.value) return false;
        const recordKey = key.value;
        const reviewId =
            activeReviewId.value ||
            `review-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        let list = comments.value;
        // 有批注时保留原文；无批注时记录系统结论，避免凭空生成用户驳回原因。
        if (!list.some((comment) => comment.reviewId === reviewId)) {
            const summary = createQcComment(
                { scope: 'clip', clipId: clipId.value },
                qc$(decision === 'reject' ? 'rejected' : 'passed'),
                {
                    reviewerName: QC_REVIEWER_NAME,
                    reviewId,
                },
            );
            list = upsertQcComment(list, summary);
        }
        list = list.map((comment) =>
            comment.reviewId === reviewId ? { ...comment, reviewDecision: decision } : comment,
        );
        if (!(await persist(list, decision))) return false;
        editor.bsState.sampleReviewDecision = decision;
        shared.reviews.value = { ...shared.reviews.value, [recordKey]: '' };
        shared.selectedCommentId.value = '';
        shared.openCommentsRequest.value += 1;
        return true;
    }

    return {
        isQcMode,
        reviewEditable,
        datasetKey,
        clipId,
        comments,
        historyComments,
        hasComments,
        refresh,
        busy,
        loading,
        failed,
        selectedCommentId: shared.selectedCommentId,
        openCommentsRequest: shared.openCommentsRequest,
        activeReviewId,
        submitComment,
        removeComment,
        finishReview,
        formatQcTargetLabel,
        formatQcTime,
        formatQcNatureLabel,
        resolveQcCommentNature,
    };
}
