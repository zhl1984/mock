<template>
    <a-modal
        :visible="visible"
        :title="title"
        :width="480"
        :destroyOnClose="true"
        wrapClassName="qc-comment-modal"
        @cancel="onCancel"
    >
        <p v-if="subtitle" class="qc-comment-modal__sub">{{ subtitle }}</p>
        <a-textarea
            v-model:value="text"
            :rows="5"
            :placeholder="placeholder"
            :maxlength="1000"
        />
        <template #footer>
            <div class="qc-comment-modal__footer">
                <div class="qc-comment-modal__nature">
                    <span class="qc-comment-modal__nature-label">评论性质</span>
                    <a-radio-group v-model:value="nature" size="small">
                        <a-radio
                            v-for="opt in QC_COMMENT_NATURE_OPTIONS"
                            :key="opt.value"
                            :value="opt.value"
                        >
                            {{ opt.label }}
                        </a-radio>
                    </a-radio-group>
                </div>
                <div class="qc-comment-modal__actions">
                    <a-button @click="onCancel">取消</a-button>
                    <a-button type="primary" :disabled="!canSubmit" @click="onOk">
                        提交
                    </a-button>
                </div>
            </div>
        </template>
    </a-modal>
</template>

<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import {
        QC_COMMENT_NATURE_DEFAULT,
        QC_COMMENT_NATURE_OPTIONS,
        type QcCommentNature,
    } from '../../common/qcComments';

    export type QcCommentSubmitPayload = {
        content: string;
        nature: QcCommentNature;
    };

    const props = defineProps<{
        visible: boolean;
        title?: string;
        subtitle?: string;
        placeholder?: string;
    }>();

    const emit = defineEmits<{
        (e: 'update:visible', v: boolean): void;
        (e: 'submit', payload: QcCommentSubmitPayload): void;
        (e: 'cancel'): void;
    }>();

    const text = ref('');
    const nature = ref<QcCommentNature>(QC_COMMENT_NATURE_DEFAULT);

    watch(
        () => props.visible,
        (v) => {
            if (v) {
                text.value = '';
                nature.value = QC_COMMENT_NATURE_DEFAULT;
            }
        },
    );

    const canSubmit = computed(() => text.value.trim().length > 0);

    function onOk() {
        if (!canSubmit.value) return;
        emit('submit', {
            content: text.value.trim(),
            nature: nature.value,
        });
        emit('update:visible', false);
    }

    function onCancel() {
        emit('update:visible', false);
        emit('cancel');
    }
</script>

<style lang="less">
    .qc-comment-modal {
        .qc-comment-modal__sub {
            margin: 0 0 10px;
            color: #8798b1;
            font-size: 13px;
        }

        .qc-comment-modal__footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }

        .qc-comment-modal__nature {
            display: flex;
            align-items: center;
            gap: 8px;
            flex: 1;
            min-width: 0;
            text-align: left;
        }

        .qc-comment-modal__nature-label {
            flex-shrink: 0;
            font-size: 13px;
            color: #334155;
            font-weight: 500;
            white-space: nowrap;
        }

        .qc-comment-modal__actions {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-left: auto;
        }

        .ant-modal-footer {
            padding: 10px 16px;
        }
    }
</style>
