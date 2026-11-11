<template>
    <a-modal
        :visible="visible"
        :title="title"
        :width="480"
        :destroyOnClose="true"
        centered
        :closable="!busy"
        :mask-closable="!busy"
        :keyboard="!busy"
        wrapClassName="designer-modal qc-comment-modal"
        @cancel="onCancel"
    >
        <template #closeIcon><CloseCircleOutlined /></template>
        <p v-if="subtitle" class="qc-comment-modal__sub">{{ subtitle }}</p>
        <div class="qc-comment-modal__form edit-class-common">
            <label class="pc-property-field"
                ><span>{{ qc$('content') }}</span>
                <a-textarea
                    v-model:value="text"
                    :rows="1"
                    :placeholder="placeholder"
                    :maxlength="1000"
                    :disabled="busy"
                />
            </label>
            <fieldset class="pc-property-field"
                ><legend>{{ qc$('type') }}</legend>
                <a-radio-group v-model:value="nature" :disabled="busy">
                    <a-radio
                        v-for="opt in QC_COMMENT_NATURE_OPTIONS"
                        :key="opt.value"
                        :value="opt.value"
                        >{{ qc$(opt.value === 'required' ? 'required' : 'suggested') }}</a-radio
                    >
                </a-radio-group>
            </fieldset>
        </div>
        <template #footer>
            <div class="qc-comment-modal__footer">
                <div class="qc-comment-modal__actions">
                    <a-button :disabled="busy" @click="onCancel">{{ qc$('cancel') }}</a-button>
                    <a-button type="primary" :loading="busy" :disabled="!canSubmit" @click="onOk">{{
                        qc$('save')
                    }}</a-button>
                </div>
            </div>
        </template>
    </a-modal>
</template>

<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import * as qcLocale from './lang';
    const qc$ = useInjectEditor().bindLocale(qcLocale);
    import {
        QC_COMMENT_NATURE_DEFAULT,
        resolveQcCommentNature,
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
        initialContent?: string;
        initialNature?: QcCommentNature;
        busy?: boolean;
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
                text.value = props.initialContent || '';
                nature.value = resolveQcCommentNature(props.initialNature);
            }
        },
    );

    const canSubmit = computed(() => !props.busy && text.value.trim().length > 0);

    /** 由调用方等待保存结果后关闭，失败保留输入内容。 */
    function onOk() {
        if (!canSubmit.value) return;
        emit('submit', {
            content: text.value.trim(),
            nature: nature.value,
        });
    }

    /** 保存期间不允许丢弃当前输入。 */
    function onCancel() {
        if (props.busy) return;
        emit('update:visible', false);
        emit('cancel');
    }
</script>

<style lang="less">
    .qc-comment-modal {
        .ant-modal-content {
            border: 1px solid #2a405d;
            border-radius: 8px;
            background: #0b1220;
            color: #dce6f5;
        }
        .ant-modal-header {
            border-bottom: 1px solid #20314a;
            border-radius: 8px 8px 0 0;
            background: #0b1220;
        }
        .ant-modal-title {
            color: #dce6f5;
            font-size: 18px;
        }
        .ant-modal-close {
            color: #8798b1;
        }
        .ant-modal-footer {
            border-color: #20314a;
        }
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
