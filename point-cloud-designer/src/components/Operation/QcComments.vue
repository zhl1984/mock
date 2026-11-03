<template>
    <div class="pc-qc-comments">
        <header class="arp-header">
            <strong>{{ qc$('title') }}</strong>
            <button
                v-if="isQcMode"
                class="arp-sample-comment"
                type="button"
                :title="qc$('sample')"
                :aria-label="qc$('sample')"
                :disabled="busy || !clipId"
                @click="openSampleComment"
                ><CommentOutlined
            /></button>
            <button
                type="button"
                class="arp-close-button"
                :aria-label="qc$('closePanel')"
                :title="qc$('close')"
                @click="emit('close')"
            >
                <CloseCircleOutlined />
            </button>
        </header>
        <div class="arp-search-row">
            <div class="arp-search">
                <SearchOutlined />
                <input v-model="keyword" :aria-label="qc$('search')" :placeholder="qc$('placeholder')" />
            </div>
            <button
                type="button"
                class="arp-filter-button"
                :aria-label="qc$('filter')"
                :title="qc$('filter')"
            >
                <FilterOutlined />
            </button>
        </div>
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
    import { computed, onBeforeUnmount, ref, watch } from 'vue';
    import { Event } from 'pc-editor';
    import * as qcLocale from '../Qc/lang';
    import {
        CloseCircleOutlined,
        DeleteOutlined,
        FilterOutlined,
        SearchOutlined,
        CommentOutlined,
    } from '@ant-design/icons-vue';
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
        isQcMode,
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
                .filter((comment) =>
                    isQcCommentTargetDeleted(comment, tracks, objects),
                )
                .map((comment) => comment.id),
        );
    });

    const reviewCards = computed(() => {
        const cards = groupQcComments(
            [...comments.value, ...historyComments.value],
            keyword.value,
        ).map((card) => ({
            ...card,
            isReviewing: isQcMode.value && card.id === activeReviewId.value,
        }));
        // 尚未保存首条批注时也显示当前审核卡片，与2D保持一致。
        if (isQcMode.value && !keyword.value.trim() && !cards.some((card) => card.isReviewing))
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
        if (isQcMode.value) await removeComment(commentId);
    }

    /** 先加载批注对应帧，再选中真实轨迹并回显该条批注。 */
    async function selectComment(comment: IQcComment) {
        if (busy.value) return;
        if (comment.scope === 'clip') {
            selectedCommentId.value = comment.id;
            // 历史样本批注只读，不允许将历史内容带入当前轮次。
            if (isQcMode.value && comment.reviewId === activeReviewId.value) openSampleComment();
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
            if (!editor.pc.selection.length) editor.showMsg('warning', qc$('objectMissing'));
        } catch (error) {
            editor.handleErr(error, qc$('locateFailed'));
        }
    }
</script>

<style lang="less">
    .pc-qc-comments {
        display: flex;
        min-height: 0;
        height: 100%;
        flex: 1;
        flex-direction: column;
        overflow: hidden;
        border-radius: 8px 0 0 8px;
        color: #dce6f5;
        background: #0b1220;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        font-size: 14px;
        // 与标注对象页共用 2D 基线，避免切换页签时继承旧版组件库行高。
        line-height: normal;
        font-synthesis: none;
        text-rendering: optimizeLegibility;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
    }
    .pc-qc-comments :where(button, input) {
        font-family: inherit;
    }
    .pc-qc-comments .arp-header {
        display: flex;
        height: 55px;
        min-height: 55px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 16px;
        border-bottom: 1px solid #20314a;
    }
    .pc-qc-comments .arp-header strong {
        font-size: 16px;
    }
    .pc-qc-comments .arp-sample-comment {
        box-sizing: border-box;
        display: grid;
        width: 30px;
        height: 30px;
        flex-shrink: 0;
        padding: 0;
        place-items: center;
        align-self: center;
        line-height: 1;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #111c2d;
        color: #b7c4d7;
        cursor: pointer;
        font-size: 16px;
    }
    .pc-qc-comments .arp-sample-comment:hover:not(:disabled),
    .pc-qc-comments .arp-sample-comment:focus-visible {
        border-color: #1668dc;
        color: #3c89e8;
    }
    .pc-qc-comments .arp-sample-comment:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .pc-qc-comments .arp-close-button {
        display: grid;
        width: 24px;
        height: 24px;
        flex: 0 0 24px;
        place-items: center;
        border: 0;
        background: transparent;
        color: #9aacbf;
        cursor: pointer;
        font-size: 18px;
    }
    .pc-qc-comments .arp-header .arp-close-button {
        margin-left: auto;
    }
    .pc-qc-comments .arp-close-button:hover {
        color: #fff;
    }
    .pc-qc-comments .arp-search-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 14px 12px 8px;
    }
    .pc-qc-comments .arp-search {
        display: flex;
        min-width: 0;
        height: 36px;
        flex: 1;
        align-items: center;
        gap: 8px;
        padding: 0 10px;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #0f1726;
        color: #8798b1;
    }
    .pc-qc-comments .arp-search input {
        width: 100%;
        min-width: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: #dce6f5;
        font-size: 13px;
    }
    .pc-qc-comments .arp-search input::placeholder {
        color: #8798b1;
    }
    .pc-qc-comments .arp-filter-button {
        display: grid;
        width: 36px;
        height: 36px;
        flex: 0 0 36px;
        place-items: center;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #0f1726;
        color: #8798b1;
        cursor: default;
        font-size: 17px;
    }
    .pc-qc-comments .arp-comments-list {
        min-height: 0;
        flex: 1;
        overflow-y: auto;
        padding: 12px;
        border-top: 1px solid #20314a;
    }
    .pc-qc-comments .arp-review-empty {
        padding: 14px 12px;
        color: #8798b1;
        text-align: left;
    }
    .pc-qc-comments .arp-review-card {
        overflow: hidden;
        border: 1px solid #2a405d;
        border-radius: 6px;
        background: #0b1220;
    }
    .pc-qc-comments .arp-review-card + .arp-review-card {
        margin-top: 12px;
    }
    .pc-qc-comments .arp-review-header {
        padding: 12px;
        border-bottom: 1px solid #2a405d;
        background: #111c2d;
    }
    .pc-qc-comments .arp-review-date {
        display: block;
        color: #dce6f5;
        font-variant-numeric: tabular-nums;
        line-height: 1.6;
        font-size: 13px;
    }
    .pc-qc-comments .arp-review-reviewer {
        margin-top: 4px;
        color: #b7c4d7;
        line-height: 1.6;
        font-size: 13px;
    }
    .pc-qc-comments .arp-review-name {
        overflow-wrap: anywhere;
    }
    .pc-qc-comments .arp-comment {
        padding: 14px 12px;
        color: #dce6f5;
        cursor: pointer;
    }
    .pc-qc-comments .arp-comment + .arp-comment {
        border-top: 1px solid #2a405d;
    }
    .pc-qc-comments .arp-comment:hover {
        background: rgb(127 150 175 / 8%);
    }
    .pc-qc-comments .arp-comment-header {
        display: flex;
        // 与2D的flex-between一致：名称相对较高的类型标记居中，正文位置不变。
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        color: #f0f5fb;
    }
    .pc-qc-comments .arp-comment-label {
        min-width: 0;
        color: #dce6f5;
        font-weight: 600;
        overflow-wrap: anywhere;
        font-size: 14px;
    }
    .pc-qc-comments .arp-comment-body {
        position: relative;
        margin-top: 8px;
        padding-right: 32px;
    }
    .pc-qc-comments .arp-comment-reason {
        min-width: 0;
        color: #b7c4d7;
        line-height: 1.7;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 13px;
    }
    .pc-qc-comments .arp-comment-delete {
        position: absolute;
        top: 0;
        right: 0;
        display: grid;
        width: 24px;
        height: 24px;
        place-items: center;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: #8798b1;
        cursor: pointer;
        font-size: 13px;
    }
    .pc-qc-comments .arp-comment-type {
        display: inline-flex;
        flex-shrink: 0;
        margin-left: auto;
        padding: 4px 10px;
        border: 1px solid currentColor;
        border-radius: 999px;
        line-height: 1.2;
        font-size: 12px;
    }
    .pc-qc-comments .arp-comment-type--must-fix {
        color: #f06b6b;
    }
    .pc-qc-comments .arp-comment-type--suggestion {
        color: #f2ad4b;
    }
    /* 保留原批注内容，以与 2D 相同的灰色区分已删除对象。 */
    .pc-qc-comments .arp-comment--deleted,
    .pc-qc-comments .arp-comment--deleted:hover {
        background: #111827;
    }
    .pc-qc-comments .arp-comment--deleted .arp-comment-header,
    .pc-qc-comments .arp-comment--deleted .arp-comment-label,
    .pc-qc-comments .arp-comment--deleted .arp-comment-reason,
    .pc-qc-comments .arp-comment--deleted .arp-comment-type {
        color: #64748b;
    }
    .pc-qc-comments .arp-comment-delete:hover {
        background: rgb(127 150 175 / 12%);
        color: #ff7875;
    }
</style>
