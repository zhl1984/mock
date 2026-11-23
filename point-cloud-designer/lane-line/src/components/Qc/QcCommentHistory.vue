<template>
    <a-drawer
        :visible="visible"
        :title="title"
        placement="right"
        :width="420"
        :destroyOnClose="false"
        wrapClassName="qc-comment-history"
        @close="onClose"
    >
        <div v-if="!list.length" class="qc-comment-history__empty">暂无质检意见</div>
        <div v-else class="qc-comment-history__list">
            <div v-for="item in list" :key="item.id" class="qc-comment-history__item">
                <div class="qc-comment-history__meta">
                    <span class="time">{{ formatQcTime(item.createdAt) }}</span>
                    <span class="reviewer">{{ item.reviewerName }}</span>
                </div>
                <div class="qc-comment-history__row">
                    <span class="qc-comment-history__target">
                        目标：{{ formatQcTargetLabel(item) }}
                    </span>
                    <span
                        class="qc-comment-history__nature"
                        :class="
                            resolveQcCommentNature(item.nature) === 'required'
                                ? 'is-required'
                                : 'is-suggested'
                        "
                    >
                        {{ formatQcNatureLabel(item.nature) }}
                    </span>
                </div>
                <div class="qc-comment-history__content">{{ item.content }}</div>
            </div>
        </div>
    </a-drawer>
</template>

<script setup lang="ts">
    import {
        formatQcNatureLabel,
        resolveQcCommentNature,
        type IQcComment,
    } from '../../common/qcComments';
    import useQcComments from './useQcComments';

    defineProps<{
        visible: boolean;
        title?: string;
        list: IQcComment[];
    }>();

    const emit = defineEmits<{
        (e: 'update:visible', v: boolean): void;
    }>();

    const { formatQcTargetLabel, formatQcTime } = useQcComments();

    function onClose() {
        emit('update:visible', false);
    }
</script>

<style lang="less">
    .qc-comment-history {
        .ant-drawer-content,
        .ant-drawer-header {
            background: #0f1726;
            color: #dce6f5;
            border-color: #1e304a;
        }

        .ant-drawer-title,
        .ant-drawer-close {
            color: #dce6f5;
        }

        .qc-comment-history__empty {
            color: #8798b1;
            font-size: 13px;
            padding: 24px 0;
            text-align: center;
        }

        .qc-comment-history__list {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        .qc-comment-history__item {
            border: 1px solid #1e304a;
            border-radius: 8px;
            background: #111827;
            padding: 12px;
        }

        .qc-comment-history__meta {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 6px;
            font-size: 12px;
            color: #8798b1;

            .reviewer {
                color: #7eb6ff;
            }
        }

        .qc-comment-history__row {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 8px;
        }

        .qc-comment-history__target {
            font-size: 12px;
            color: #b8c7dc;
            flex: 1;
            min-width: 0;
        }

        .qc-comment-history__nature {
            flex-shrink: 0;
            font-size: 12px;
            font-weight: 600;
            line-height: 1.4;
            padding: 1px 6px;
            border-radius: 4px;

            &.is-required {
                color: #fecaca;
                background: rgba(220, 38, 38, 0.22);
                border: 1px solid rgba(248, 113, 113, 0.45);
            }

            &.is-suggested {
                color: #93c5fd;
                background: rgba(37, 99, 235, 0.18);
                border: 1px solid rgba(96, 165, 250, 0.35);
            }
        }

        .qc-comment-history__content {
            white-space: pre-wrap;
            word-break: break-word;
            font-size: 13px;
            line-height: 1.5;
            color: #dce6f5;
        }
    }
</style>
