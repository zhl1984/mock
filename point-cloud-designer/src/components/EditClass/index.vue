<template>
    <div class="edit-class-common" v-show="state.objectId">
        <div class="edit-class-header">
            <div class="edit-class-title">
                <span>{{ $$('cuboid-title') }} {{ state.trackName || state.objectId }}</span>
                <template v-if="!state.isBatch && !state.isInvisible">
                    <EyeInvisibleOutlined
                        @click.stop="onToggleTrackVisible"
                        v-if="!state.trackVisible"
                        class="title-icon"
                    />
                    <EyeOutlined
                        @click.stop="onToggleTrackVisible"
                        v-else
                        class="title-icon"
                    />
                </template>
            </div>
            <CloseCircleOutlined v-show="showClose" @click="onClose" class="close" />
        </div>
        <div class="view-class-wrap" ref="container">
            <div class="meta-card">
                <div class="meta-row">
                    <span>{{ $$('source-title') }}</span>
                    <strong>{{ state.sourceLabel || '-' }}</strong>
                </div>
                <div class="meta-row">
                    <span>{{ $$('annotator-title') }}</span>
                    <strong>{{ state.annotator || '-' }}</strong>
                </div>
                <div class="meta-row">
                    <span>{{ $$('created-title') }}</span>
                    <strong>{{ state.createdAt || '-' }}</strong>
                </div>
            </div>

            <div v-if="isQcMode" class="edit-section qc-object-section">
                <QcCommentButton
                    :label="$$('btn-qc-comment')"
                    @click="objectModalVisible = true"
                />
            </div>

            <div v-show="state.modelClass" class="edit-section">
                <div class="section-title">{{ $$('predict-class') }}</div>
                <span class="item limit active"><FileMarkdownOutlined />{{ state.modelClass }}</span>
            </div>

            <div class="edit-section attr-section">
                <div class="section-title">{{ $$('attributes-title') }}</div>
                <div class="fixed-attr-list">
                    <div class="fixed-attr-item">
                        <div class="name">{{ $$('occlusion-title') }}</div>
                        <a-radio-group
                            size="small"
                            :disabled="!canEdit()"
                            :value="state.occlusion"
                            @change="onFixedRadioChange('occlusion', $event)"
                        >
                            <a-radio value="yes">{{ $$('yes-title') }}</a-radio>
                            <a-radio value="no">{{ $$('no-title') }}</a-radio>
                        </a-radio-group>
                    </div>
                    <div class="fixed-attr-item">
                        <div class="name">{{ $$('confidence-level-title') }}</div>
                        <a-radio-group
                            size="small"
                            :disabled="!canEdit()"
                            :value="state.confidenceLevel"
                            @change="onFixedRadioChange('confidence', $event)"
                        >
                            <a-radio value="high">{{ $$('high-title') }}</a-radio>
                            <a-radio value="medium">{{ $$('medium-title') }}</a-radio>
                            <a-radio value="low">{{ $$('low-title') }}</a-radio>
                        </a-radio-group>
                    </div>
                </div>
                <ObjectAttr
                    v-if="state.attrs.length > 0"
                    :state="state"
                    @change="onAttChange"
                    @copy-from="copyAttrFrom"
                />
                <div v-else class="no-attrs">{{ $$('no-data') }}</div>
            </div>

        </div>

        <QcCommentModal
            v-model:visible="objectModalVisible"
            :title="$$('qc-object-modal-title')"
            :subtitle="objectModalSubtitle"
            :placeholder="$$('qc-comment-placeholder')"
            @submit="onObjectCommentSubmit"
        />
    </div>
</template>

<script setup lang="ts">
    import { useInjectEditor } from '../../state';
    import {
        EyeOutlined,
        CloseCircleOutlined,
        FileMarkdownOutlined,
        EyeInvisibleOutlined,
    } from '@ant-design/icons-vue';
    import * as locale from './lang';

    import ObjectAttr from './ObjectAttr.vue';
    import QcCommentButton from '../Qc/QcCommentButton.vue';
    import QcCommentModal from '../Qc/QcCommentModal.vue';
    import useQcComments from '../Qc/useQcComments';
    import type { QcCommentNature } from '../../common/qcComments';

    import useUI from '../../hook/useUI';
    import useEditClass from './useEditClass';
    import { computed, ref, onMounted } from 'vue';

    interface IProps {
        // option: IClassOption;
        showClose: boolean;
    }

    // ***************Props and Emits***************
    let props = defineProps<IProps>();
    // let emit = defineEmits(['close']);
    // let props = defineProps<IProps>();
    // *********************************************

    let container = ref(null as any as HTMLDivElement);
    let { canEdit } = useUI();
    let editor = useInjectEditor();
    let TState = editor.state;
    // let EState = editor.state;
    let $$ = editor.bindLocale(locale);
    const { isQcMode, clipId, submitComment } = useQcComments();
    const objectModalVisible = ref(false);

    onMounted(() => {
        container.value.addEventListener('scroll', editor.blurPage);
    });

    function onClose() {
        // emit('close');
        control.close();
    }

    let {
        state,
        update,
        control,
        onAttChange,
        onFixedAttrChange,
        // onObjectStatusChange,
        copyAttrFrom,
        onToggleTrackVisible,
        // toggleStandard,
    } = useEditClass();

    const objectModalSubtitle = computed(() => {
        const track = state.trackName || state.objectId || '-';
        const cls = state.classType || state.modelClass || '-';
        return `${$$('qc-object-modal-sub')} · ${cls} · ${track}`;
    });

    function onObjectCommentSubmit(payload: { content: string; nature: QcCommentNature }) {
        const frame = editor.getCurrentFrame?.() || TState.frames[TState.frameIndex];
        const frameNo = editor.getFrameSortNo?.() || TState.frameIndex + 1;
        const classConfig = editor.getClassType?.(state.classType);
        const classLabel =
            classConfig?.label || classConfig?.name || state.classType || state.modelClass || '';
        const ok = submitComment(
            {
                scope: 'object',
                clipId: clipId.value,
                frameId: frame?.id != null ? String(frame.id) : undefined,
                frameNo,
                trackId: state.trackId || undefined,
                objectId: state.objectId || undefined,
                classLabel: classLabel || undefined,
                trackName: state.trackName || undefined,
            },
            payload.content,
            payload.nature,
        );
        if (ok) editor.showMsg('success', $$('qc-comment-ok'));
    }

    defineExpose({
        update,
    });

    function onFixedRadioChange(name: 'occlusion' | 'confidence', event: any) {
        onFixedAttrChange(name, event.target.value);
    }
</script>

<style lang="less">
    .edit-class-common {
        position: relative;
        color: #dce6f5;

        .view-class-wrap {
            overflow: auto;
            max-height: calc(100vh - 260px);
            min-height: 220px;
            padding: 0 16px 16px;
        }

        .attr-container {
            margin-top: 8px;
        }

        .instance-list {
            max-height: 200px;
            overflow-y: auto;
            // min-height: 100px;
        }

        .close {
            color: #9aacbf;
            font-size: 18px;
            cursor: pointer;

            &:hover {
                color: #ffffff;
            }
        }

        .class-list {
            text-align: left;
        }

        .attr-item {
            text-align: left;
            margin-bottom: 14px;
            .name {
                font-size: 14px;
                line-height: 24px;
                color: #b8c7dc;
            }

            .value {
                padding: 4px 0 0;
            }
        }

        .item {
            background: #111c2d;
            padding: 3px 6px;
            margin-right: 8px;
            margin-bottom: 8px;
            white-space: nowrap;
            border-radius: 3px;
            display: inline-block;
            cursor: pointer;
            vertical-align: middle;
            max-width: 140px;
            border: 1px solid #2a405d;
            color: #dce6f5;

            .anticon,
            .iconfont {
                margin-right: 4px;
            }

            &.active,
            &:hover {
                background: #177ddc;
                border-color: #177ddc;
                color: white !important;
            }
        }

        .item-header {
            height: 40px;
            display: flex;
            align-items: center;
            color: #d5d5d5;
        }

        .sub-header {
            height: 28px;
            display: flex;
            align-items: center;
            color: #dce6f5;
            font-size: 14px;
            font-weight: 600;
        }

        .item-content {
            padding-left: 20px;
        }

        .title-icon {
            font-size: 14px;
            margin-left: 4px;
            cursor: pointer;
            color: #9aacbf;
        }

        .title1 {
            font-size: 14px;
            font-weight: bold;
        }
        .title2 {
            font-size: 12px;
            line-height: 20px;
            color: #bfbfbf;
        }

        .copy {
            font-size: 16px;
            margin-left: 6px;
            cursor: pointer;
        }

        .ant-input,
        .no-attrs,
        .ant-select-single .ant-select-selector .ant-select-selection-item,
        .ant-radio-button-wrapper,
        .attr-item .name,
        .ant-radio-wrapper {
            color: #cbcbcb;
        }

        .ant-radio-button-wrapper,
        .ant-radio-button-wrapper:first-child {
            border: 1px solid #177ddc;
        }

        .ant-radio-button-wrapper:hover {
            border: 1px solid #177ddc;
            color: white;
        }

        .ant-radio-button-wrapper-checked {
            background: #177ddc;
            color: white;
        }

        .edit-class-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 16px 16px 10px;
            border-bottom: 1px solid #1e304a;
        }

        .edit-class-title {
            display: flex;
            align-items: center;
            gap: 4px;
            color: #dce6f5;
            font-size: 16px;
            font-weight: 700;
        }

        .meta-card,
        .edit-section {
            border: 1px solid #1e304a;
            border-radius: 8px;
            background: #111827;
        }

        .meta-card {
            margin-top: 16px;
            padding: 10px 12px;
        }

        .meta-row {
            display: grid;
            grid-template-columns: 90px minmax(0, 1fr);
            gap: 10px;
            align-items: center;
            min-height: 24px;
            color: #8798b1;
            font-size: 13px;

            strong {
                min-width: 0;
                text-align: right;
                color: #dce6f5;
                font-weight: 500;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
        }

        .edit-section {
            margin-top: 12px;
            padding: 12px;
        }

        .section-title {
            margin-bottom: 10px;
            color: #dce6f5;
            font-size: 14px;
            font-weight: 700;
        }

        .attr-section {
            .fixed-attr-list {
                margin-bottom: 8px;
            }

            .fixed-attr-item {
                margin-bottom: 14px;

                .name {
                    font-size: 14px;
                    line-height: 24px;
                    color: #b8c7dc;
                }
            }

            .attr-container {
                max-height: none;
                overflow: visible;
            }

            .ant-radio-wrapper,
            .ant-checkbox-wrapper {
                color: #cbd6e6;
                margin-right: 14px;
            }

            .ant-radio-inner,
            .ant-checkbox-inner {
                background: #111c2d;
                border-color: #385577;
            }

            .ant-radio-checked .ant-radio-inner,
            .ant-checkbox-checked .ant-checkbox-inner {
                background: #177ddc;
                border-color: #177ddc;
            }

            .ant-select,
            .ant-input {
                width: 100% !important;
            }

            .ant-select-selector,
            .ant-input {
                background: #111c2d !important;
                border-color: #2a405d !important;
                color: #dce6f5 !important;
                border-radius: 6px !important;
            }
        }

        .qc-object-section {
            display: flex;
            justify-content: flex-start;
        }

        .class-msg-box {
            padding: 10px;
            border: 1px solid #3a3a3a;
            margin-top: 10px;

            .content-wrap {
                color: #b1b1b1;
            }

            .btn {
                text-align: right;
                margin-top: 10px;
            }
        }

        .pick {
            font-size: 18px;
            margin-left: 10px;
            cursor: pointer;
        }

        // ant
        .ant-tag {
            border-radius: 4px;
        }
    }
</style>
