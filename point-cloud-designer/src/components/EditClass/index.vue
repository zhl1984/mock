<template>
    <div class="edit-class-common annotation-detail-panel" v-show="state.objectId">
        <AnnotationPanelHeader
            class="adp-header"
            :title="$$('object-properties-title')"
            close-label="关闭对象属性"
            close-title="关闭"
            :hide-close="!showClose"
            @drag-start="handleHeaderPointerDown"
            @close="onClose"
            ><template #title-actions>
                <button
                    v-if="TState.isSeriesFrame && TState.config.showTimeline && !isQcMode && canEdit()"
                    type="button"
                    class="adp-sync-button"
                    :title="$$('sync-title')"
                    :aria-label="$$('sync-title')"
                    :disabled="attributeSync.disabled.value"
                    @pointerdown.stop
                    @click="attributeSync.handleOpen"
                >
                    <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <path
                            d="M8 5h8M8 10h8M8 15h8M8 20h8M4 19C1 14 1 9 5 4M2 5l3-1 .5 3M20 5c3 5 3 10-1 15M22 19l-3 1-.5-3"
                        />
                    </svg>
                </button> </template
            ><template #actions><slot name="header-actions" /></template
        ></AnnotationPanelHeader>
        <div class="adp-form" ref="container">
            <div class="attr-section">
                <label v-if="TState.isSeriesFrame && TState.config.showTimeline" class="adp-field">
                    <span>{{ $$('property-track-id') }}<span class="adp-required" aria-hidden="true"> *</span></span>
                    <a-input
                        :value="state.trackId || '-'"
                        readonly
                        aria-required="true"
                        :aria-invalid="!state.trackId.trim()"
                        :title="state.trackId"
                    />
                </label>
                <label class="adp-field">
                    <span>{{ $$('property-label') }}<span class="adp-required" aria-hidden="true"> *</span></span>
                    <a-select
                        :value="state.classType"
                        :disabled="!canEdit()"
                        :options="labelOptions"
                        aria-required="true"
                        :aria-invalid="!editor.getClassType(state.classType)"
                        show-search
                        option-filter-prop="label"
                        dropdown-class-name="iaw-property-select-dropdown font-base"
                        @change="handleLabelChange"
                    />
                </label>
                <label class="adp-field">
                    <span>{{ $$('property-object-name') }}<span class="adp-required"> *</span></span>
                    <a-input
                        :value="state.trackName"
                        :status="state.trackName.trim() ? undefined : 'error'"
                        :aria-invalid="!state.trackName.trim()"
                        :disabled="!canEdit()"
                        @update:value="handleNameChange"
                    />
                </label>
                <label class="adp-field">
                    <span>{{ $$('property-custom-1') }}</span>
                    <a-input
                        :value="state.customProperties.customProperty1"
                        :disabled="!canEdit()"
                        @update:value="handleCustomTextChange"
                    />
                </label>
                <fieldset class="adp-fieldset">
                    <legend>{{ $$('property-custom-2') }}</legend>
                    <a-radio-group
                        :value="state.customProperties.customProperty2"
                        :disabled="!canEdit()"
                        @update:value="handleCustomRadioChange"
                    >
                        <a-radio v-for="option in propertyOptions" :key="option.value" :value="option.value">
                            {{ option.label }}
                        </a-radio>
                    </a-radio-group>
                </fieldset>
                <fieldset class="adp-fieldset">
                    <legend>{{ $$('property-custom-3') }}</legend>
                    <a-checkbox-group
                        :value="state.customProperties.customProperty3"
                        :disabled="!canEdit()"
                        @update:value="handleCustomChecksChange"
                    >
                        <a-checkbox v-for="option in propertyOptions" :key="option.value" :value="option.value">
                            {{ option.label }}
                        </a-checkbox>
                    </a-checkbox-group>
                </fieldset>
            </div>
        </div>
        <div v-if="reviewEditable" class="adp-quality-comment-section">
            <div class="adp-quality-comment-divider" aria-hidden="true" />
            <header class="adp-quality-comment-header"
                ><strong>{{ qc$('object') }}</strong></header
            >
            <div class="adp-form"
                ><label class="adp-field">
                    <span>{{ qc$('content') }}</span>
                    <a-textarea
                        v-model:value="commentContent"
                        :rows="1"
                        :maxlength="1000"
                        :disabled="qcBusy"
                        :placeholder="qc$('placeholder')"
                    />
                </label>
                <fieldset class="adp-fieldset">
                    <legend>{{ qc$('type') }}</legend>
                    <a-radio-group v-model:value="commentNature" :disabled="qcBusy">
                        <a-radio value="required">{{ qc$('required') }}</a-radio>
                        <a-radio value="suggested">{{ qc$('suggested') }}</a-radio>
                    </a-radio-group>
                </fieldset>
            </div>
        </div>
        <footer v-if="reviewEditable" class="adp-footer">
            <button
                type="button"
                class="adp-quality-comment-button"
                :disabled="qcBusy || !commentContent.trim()"
                @click="handleObjectCommentSave"
                >{{ qc$('save') }}</button
            >
        </footer>
        <AttributeSyncModal
            :open="attributeSync.open.value"
            :busy="attributeSync.busy.value"
            :current-frame="attributeSync.currentFrame.value"
            :total-frames="attributeSync.totalFrames.value"
            @cancel="attributeSync.handleCancel"
            @confirm="attributeSync.handleConfirm"
        />
    </div>
</template>

<script setup lang="ts">
    import '../../../../src/views/image-annotation-workbench/panel-properties.less';
    import { useInjectEditor } from '../../state';
    import AnnotationPanelHeader from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelHeader.vue';
    import * as locale from './lang';
    import * as qcLocale from '../Qc/lang';

    import useQcComments from '../Qc/useQcComments';
    import {
        sameQcTarget,
        resolveQcCommentNature,
        type IQcObjectTarget,
        type QcCommentNature,
    } from '../../common/qcComments';

    import useUI from '../../hook/useUI';
    import useEditClass from './useEditClass';
    import AttributeSyncModal from './AttributeSyncModal.vue';
    import useAttributeSync from './useAttributeSync';
    import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue';

    interface IProps {
        // option: IClassOption;
        showClose: boolean;
    }

    // ***************Props and Emits***************
    let props = defineProps<IProps>();
    const emit = defineEmits<{
        (event: 'drag-start', pointer: PointerEvent): void;
        (event: 'close'): void;
    }>();
    // let emit = defineEmits(['close']);
    // let props = defineProps<IProps>();
    // *********************************************

    const container = ref<HTMLDivElement>();
    let { canEdit } = useUI();
    let editor = useInjectEditor();
    let TState = editor.state;
    // let EState = editor.state;
    let $$ = editor.bindLocale(locale);
    const qc$ = editor.bindLocale(qcLocale);
    const {
        isQcMode,
        reviewEditable,
        clipId,
        comments,
        selectedCommentId,
        submitComment,
        busy: qcBusy,
    } = useQcComments();
    const commentContent = ref('');
    const commentNature = ref<QcCommentNature>('required');
    // 属性标签与 2D 一样平铺展示，搜索和现有类别命令继续使用真实标签数据。
    const labelOptions = computed(() =>
        TState.classTypes.map((item) => ({
            value: item.id,
            label: item.label || item.name,
        })),
    );
    // 两组示例选项仅用于本轮属性原型，值稳定以支持编辑回显。
    const propertyOptions = computed(() => [
        { value: 'option1', label: $$('property-option-1') },
        { value: 'option2', label: $$('property-option-2') },
        { value: 'option3', label: $$('property-option-3') },
    ]);

    onMounted(() => {
        container.value?.addEventListener('scroll', editor.blurPage);
    });
    onBeforeUnmount(() => {
        container.value?.removeEventListener('scroll', editor.blurPage);
    });

    /** 标题可拖动，圆圈关闭图标继续使用原点击行为。 */
    function handleHeaderPointerDown(event: PointerEvent) {
        if (event.target instanceof Element && event.target.closest('.anticon')) return;
        emit('drag-start', event);
    }

    /** 关闭仅隐藏属性卡片，保留当前对象选择。 */
    function onClose() {
        emit('close');
    }

    let { state, update, control, onClassChange, onCustomPropertyChange, onObjectNameChange } =
        useEditClass();
    const attributeSync = useAttributeSync(() => state.objectId);

    /** 标签选择沿用现有轨迹类别命令和颜色更新。 */
    function handleLabelChange(value: string) {
        if (!canEdit() || state.classType === value || !editor.getClassType(value)) return;
        state.classType = value;
        // 自定义字段不随标签变化清空，跨帧类别和颜色仍由原命令更新。
        onClassChange(true);
    }

    /** 对象名称写回轨迹，质检模式保持只读。 */
    function handleNameChange(value: string) {
        if (canEdit()) onObjectNameChange(value);
    }

    /** 文本字段立即提交，快速切换对象也不会串写。 */
    function handleCustomTextChange(value: string) {
        if (canEdit()) onCustomPropertyChange('customProperty1', value);
    }

    /** 单选只接受当前三个原型选项。 */
    function handleCustomRadioChange(value: string) {
        if (canEdit() && propertyOptions.value.some((option) => option.value === value)) {
            onCustomPropertyChange('customProperty2', value);
        }
    }

    /** 复选值复制后提交，避免控件与历史命令共享可变数组。 */
    function handleCustomChecksChange(value: string[]) {
        if (!canEdit()) return;
        const selected = value.filter((item) =>
            propertyOptions.value.some((option) => option.value === item),
        );
        onCustomPropertyChange('customProperty3', selected);
    }

    // 批注目标随当前帧和对象身份变化；同轨迹不同帧的批注互不串写。
    const commentTarget = computed<IQcObjectTarget>(() => {
        const frame = editor.getCurrentFrame?.() || TState.frames[TState.frameIndex];
        const frameNo = editor.getFrameSortNo?.() || TState.frameIndex + 1;
        const classConfig = editor.getClassType?.(state.classType);
        const classLabel =
            classConfig?.label || classConfig?.name || state.classType || state.modelClass || '';
        return {
            scope: 'object',
            clipId: clipId.value,
            frameId: frame?.id != null ? String(frame.id) : undefined,
            frameNo,
            trackId: state.trackId || undefined,
            objectId: state.objectId || undefined,
            classLabel: classLabel || undefined,
            trackName: state.trackName || undefined,
        };
    });
    const displayedComment = computed(() => {
        const list = comments.value.filter((comment) => sameQcTarget(comment, commentTarget.value));
        return list.find((comment) => comment.id === selectedCommentId.value) || list[0];
    });
    // 点击历史批注显示该条原文；切换目标时显示该对象最近保存的内容。
    watch(
        [commentTarget, displayedComment],
        () => {
            commentContent.value = displayedComment.value?.content || '';
            commentNature.value = resolveQcCommentNature(displayedComment.value?.nature);
        },
        { immediate: true },
    );

    /** 保存成功后共享列表立即回显，失败时保留当前输入以便重试。 */
    async function handleObjectCommentSave(): Promise<void> {
        const saved = await submitComment(
            commentTarget.value,
            commentContent.value,
            commentNature.value,
        );
        if (saved) editor.showMsg('success', qc$('saved'));
    }

    defineExpose({
        update,
    });
</script>
