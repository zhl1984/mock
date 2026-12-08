<template>
    <div class="pc-qc-comments">
        <AnnotationPanelHeader
            :title="qc$('title')"
            :close-label="qc$('closePanel')"
            :close-title="qc$('close')"
            @close="emit('close')"
            ><template #before-actions
                ><button
                    v-if="reviewEditable"
                    class="arp-sample-comment"
                    type="button"
                    :title="qc$('sample')"
                    :aria-label="qc$('sample')"
                    :disabled="busy || !clipId"
                    @click="openSampleComment"
                    ><CommentOutlined
                /></button> </template
            ><template #actions><slot name="header-actions" /></template
        ></AnnotationPanelHeader>
        <AnnotationPanelSearch
            v-model="keyword"
            :label="qc$('search')"
            :placeholder="qc$('placeholder')"
            show-filter
            :filter-label="qc$('filter')"
        />
        <div class="arp-comments-list">
            <div v-if="loading" class="arp-review-empty">{{ qc$('loading') }}</div>
            <button v-else-if="failed" class="arp-review-empty" @click="refresh">{{
                qc$('retry')
            }}</button>
            <div v-else-if="!reviewCards.length" class="arp-review-empty">{{ qc$('noMatch') }}</div>
            <article v-for="card in reviewCards" :key="card.id" class="arp-review-card">
                <header class="arp-review-header">
                    <span v-if="card.isReviewing" class="arp-review-date">{{
                        qc$('reviewing')
                    }}</span>
                    <time v-else class="arp-review-date">{{ formatQcTime(card.createdAt) }}</time>
                    <div class="arp-review-reviewer">
                        <span>{{ qc$('reviewer') }}</span>
                        <span class="arp-review-name">{{ card.reviewerName }}</span>
                    </div>
                </header>
                <div v-if="!card.comments.length" class="arp-review-empty">{{ qc$('empty') }}</div>
                <section
                    v-for="item in card.comments"
                    :key="item.id"
                    class="arp-comment"
                    :class="{ 'arp-comment--deleted': deletedCommentIds.has(item.id) }"
                    :title="formatQcTargetLabel(item)"
                    @click="selectComment(item)"
                >
                    <div class="arp-comment-header flex-between">
                        <strong class="arp-comment-label">{{ formatQcObjectName(item) }}</strong>
                        <span
                            class="arp-comment-type"
                            :class="
                                resolveQcCommentNature(item.nature) === 'required'
                                    ? 'arp-comment-type--must-fix'
                                    : 'arp-comment-type--suggestion'
                            "
                        >
                            {{ formatQcNatureLabel(item.nature) }}
                        </span>
                    </div>
                    <div class="arp-comment-body">
                        <div class="arp-comment-reason">{{ item.content }}</div>
                        <button
                            v-if="card.isReviewing"
                            type="button"
                            class="arp-comment-delete"
                            :title="qc$('delete')"
                            :aria-label="qc$('delete')"
                            :disabled="busy"
                            @click.stop="deleteComment(item.id)"
                        >
                            <DeleteOutlined />
                        </button>
                    </div>
                </section>
            </article>
        </div>
        <QcCommentModal
            v-model:visible="commentModalVisible"
            :title="qc$('sample')"
            :placeholder="qc$('placeholder')"
            :initial-content="sampleComment?.content"
            :initial-nature="sampleComment?.nature"
            :busy="busy"
            @submit="onCommentSubmit"
        />
    </div>
</template>

<script setup lang="ts">
    import AnnotationPanelHeader from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelHeader.vue';
    import AnnotationPanelSearch from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelSearch.vue';
    import { computed, onBeforeUnmount, ref, watch } from 'vue';
    import { Event } from 'pc-editor';
    import * as qcLocale from '../Qc/lang';
    import { DeleteOutlined, CommentOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import QcCommentModal from '../Qc/QcCommentModal.vue';
    import useQcComments from '../Qc/useQcComments';
    import {
        formatQcObjectName,
        groupQcComments,
        isQcCommentTargetDeleted,
        QC_REVIEWER_NAME,
        type IQcComment,
        type QcCommentNature,
    } from '../../common/qcComments';

    const editor = useInjectEditor();
    const qc$ = editor.bindLocale(qcLocale);
    const emit = defineEmits<{ (event: 'close'): void }>();
    const keyword = ref('');
    const commentModalVisible = ref(false);
    const objectRevision = ref(0);
    const {
        reviewEditable,
        clipId,
        comments,
        historyComments,
        submitComment,
        removeComment,
        formatQcTargetLabel,
        formatQcTime,
        formatQcNatureLabel,
        resolveQcCommentNature,
        refresh,
        busy,
        loading,
        failed,
        selectedCommentId,
        activeReviewId,
    } = useQcComments();

    /** 编辑器缓存不是响应式集合；增删、撤销恢复及加载后重新判断目标是否存在。 */
    function refreshCommentTargets(): void {
        objectRevision.value += 1;
    }
    const targetEvents = [
        Event.ANNOTATE_ADD,
        Event.ANNOTATE_REMOVE,
        Event.ANNOTATE_CHANGE,
        Event.ANNOTATE_LOAD,
        Event.ANNOTATE_CLEAR,
        Event.FRAME_CHANGE,
    ];
    targetEvents.forEach((event) => editor.addEventListener(event, refreshCommentTargets));
    onBeforeUnmount(() => {
        targetEvents.forEach((event) => editor.removeEventListener(event, refreshCommentTargets));
    });

    // 与 2D 一致检查整个样本，隐藏或未出现在当前帧的轨迹不算删除。
    const deletedCommentIds = computed(() => {
        void objectRevision.value;
        const tracks = new Set<string>();
        const objects = new Set<string>();
        const frames = editor.state.frames;
        let complete = frames.length > 0;
        frames.forEach((frame) => {
            const annotations = editor.dataManager.getFrameObject(frame.id);
            if (!annotations) complete = false;
            annotations?.forEach((object) => {
                if (object.userData.trackId) tracks.add(object.userData.trackId);
                objects.add(object.uuid);
                if (object.userData.id) objects.add(object.userData.id);
            });
        });
        // 未加载完整时保持正常显示，不能把尚未读取的对象当成已删除。
        if (!complete) return new Set<string>();
        return new Set(
            [...comments.value, ...historyComments.value]
                .filter((comment) => isQcCommentTargetDeleted(comment, tracks, objects))
                .map((comment) => comment.id),
        );
    });

    const reviewCards = computed(() => {
        const cards = groupQcComments(
            [...comments.value, ...historyComments.value],
            keyword.value,
        ).map((card) => ({
            ...card,
            isReviewing: reviewEditable.value && card.id === activeReviewId.value,
        }));
        // 尚未保存首条批注时也显示当前审核卡片，与2D保持一致。
        if (reviewEditable.value && !keyword.value.trim() && !cards.some((card) => card.isReviewing))
            cards.unshift({
                id: 'reviewing',
                createdAt: '',
                reviewerName: QC_REVIEWER_NAME,
                comments: [],
                isReviewing: true,
            });
        return cards;
    });
    const sampleComment = computed(() => {
        return comments.value.find(
            (comment) => comment.scope === 'clip' && comment.reviewId === activeReviewId.value,
        );
    });

    watch([clipId, () => (editor.bsState as { demoClipIndex?: number }).demoClipIndex], () =>
        refresh(),
    );

    /** 打开样本批注时回显最近内容，切换样本不串用弹窗草稿。 */
    function openSampleComment() {
        if (!busy.value) commentModalVisible.value = true;
    }
    watch(clipId, () => {
        commentModalVisible.value = false;
    });

    /** 保存成功后才关闭弹窗；失败时保留当前输入。 */
    async function onCommentSubmit(payload: { content: string; nature: QcCommentNature }) {
        const result = await submitComment(
            { scope: 'clip', clipId: clipId.value },
            payload.content,
            payload.nature,
        );
        if (result) {
            commentModalVisible.value = false;
            editor.showMsg('success', qc$('saved'));
        }
    }

    /** 仅在质检模式调用异步删除，失败不改变当前卡片。 */
    async function deleteComment(commentId: string) {
        if (reviewEditable.value) await removeComment(commentId);
    }

    /** 先加载批注对应帧，再选中真实轨迹并回显该条批注。 */
    async function selectComment(comment: IQcComment) {
        if (busy.value) return;
        if (comment.scope === 'clip') {
            selectedCommentId.value = comment.id;
            // 历史样本批注只读，不允许将历史内容带入当前轮次。
            if (reviewEditable.value && comment.reviewId === activeReviewId.value) openSampleComment();
            return;
        }
        if (!comment.trackId) return;
        const frameIndex = comment.frameId
            ? editor.state.frames.findIndex((frame) => String(frame.id) === String(comment.frameId))
            : -1;
        try {
            if (frameIndex >= 0 && frameIndex !== editor.state.frameIndex)
                await editor.loadFrame(frameIndex);
            selectedCommentId.value = comment.id;
            editor.selectByTrackId(comment.trackId);
            editor.state.config.showClassView = true;
            if (!editor.pc.selection.length) {
                editor.showMsg('warning', qc$('objectMissing'));
                return;
            }
            const object = editor.pc.getAnnotate3D().find((item) => editor.pc.selection.includes(item));
            if (object) {
                editor.viewManager.getMainView()?.centerOnPosition(
                    object.getWorldPosition(object.position.clone()),
                );
            }
        } catch (error) {
            editor.handleErr(error, qc$('locateFailed'));
        }
    }
</script>

<style scoped>
    .pc-qc-comments {
        display: flex;
        min-width: 0;
        min-height: 0;
        height: 100%;
        flex: 1;
        flex-direction: column;
        overflow: hidden;
    }
</style>
