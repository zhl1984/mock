<template>
    <div class="edit-class-common" v-show="state.objectId" @pointerdown.stop>
        <div class="edit-class-header" @pointerdown="handleHeaderPointerDown">
            <div class="edit-class-title">
                <span>{{ $$('object-properties-title') }}</span>
                <button v-if="!isQcMode && canEdit()" type="button" class="pc-property-sync"
                    :title="$$('sync-title')" :aria-label="$$('sync-title')"
                    :disabled="attributeSync.disabled.value" @pointerdown.stop @click="attributeSync.handleOpen">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none"
                        stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M8 5h8M8 10h8M8 15h8M8 20h8M4 19C1 14 1 9 5 4M2 5l3-1 .5 3M20 5c3 5 3 10-1 15M22 19l-3 1-.5-3" />
                    </svg>
                </button>
            </div>
            <CloseCircleOutlined v-show="showClose" @click="onClose" class="close" />
        </div>
        <div class="view-class-wrap" ref="container">
            <div class="attr-section">
                <label class="pc-property-field">
                    <span>{{ $$('property-label') }}</span>
                    <a-select
                        :value="state.classType"
                        :disabled="!canEdit()"
                        :options="labelOptions"
                        show-search
                        option-filter-prop="label"
                        dropdown-class-name="pc-property-select-dropdown"
                        @change="handleLabelChange"
                    />
                </label>
                <label class="pc-property-field">
                    <span>{{ $$('property-object-name') }}</span>
                    <a-input
                        :value="state.trackName"
                        :disabled="!canEdit()"
                        @update:value="handleNameChange"
                    />
                </label>
                <label class="pc-property-field">
                    <span>{{ $$('property-custom-1') }}</span>
                    <a-input
                        :value="state.customProperties.customProperty1"
                        :disabled="!canEdit()"
                        @update:value="handleCustomTextChange"
                    />
                </label>
                <fieldset class="pc-property-field">
                    <legend>{{ $$('property-custom-2') }}</legend>
                    <a-radio-group
                        :value="state.customProperties.customProperty2"
                        :disabled="!canEdit()"
                        :options="propertyOptions"
                        @update:value="handleCustomRadioChange"
                    />
                </fieldset>
                <fieldset class="pc-property-field">
                    <legend>{{ $$('property-custom-3') }}</legend>
                    <a-checkbox-group
                        :value="state.customProperties.customProperty3"
                        :disabled="!canEdit()"
                        :options="propertyOptions"
                        @update:value="handleCustomChecksChange"
                    />
                </fieldset>
            </div>
            <div v-if="isQcMode" class="edit-section qc-object-section">
                <div class="pc-object-comment-divider" aria-hidden="true" />
                <header class="pc-object-comment-header"
                    ><strong>{{ qc$('object') }}</strong></header
                >
                <label class="pc-property-field">
                    <span>{{ qc$('content') }}</span>
                    <a-textarea
                        v-model:value="commentContent"
                        :rows="1"
                        :maxlength="1000"
                        :disabled="qcBusy"
                        :placeholder="qc$('placeholder')"
                    />
                </label>
                <fieldset class="pc-property-field">
                    <legend>{{ qc$('type') }}</legend>
                    <a-radio-group v-model:value="commentNature" :disabled="qcBusy">
                        <a-radio value="required">{{ qc$('required') }}</a-radio>
                        <a-radio value="suggested">{{ qc$('suggested') }}</a-radio>
                    </a-radio-group>
                </fieldset>
            </div>
        </div>
        <footer v-if="isQcMode" class="pc-object-comment-footer">
            <button
                type="button"
                class="pc-object-comment-save"
                :disabled="qcBusy || !commentContent.trim()"
                @click="handleObjectCommentSave"
                >{{ qc$('save') }}</button
            >
        </footer>
        <AttributeSyncModal :open="attributeSync.open.value" :busy="attributeSync.busy.value"
            :current-frame="attributeSync.currentFrame.value" :total-frames="attributeSync.totalFrames.value"
            @cancel="attributeSync.handleCancel" @confirm="attributeSync.handleConfirm" />
    </div>
</template>

<style lang="less">
    // 此菜单挂在 body；专属类隔离旧版 Ant 全局规则，与 2D 属性菜单使用同一组尺寸和颜色。
    .pc-property-select-dropdown.ant-select-dropdown {
        --pc-property-menu-bg: #111c2d;
        --pc-property-menu-border: #2a405d;
        --pc-property-menu-text: #dce6f5;
        --pc-property-menu-hover: #14243a;
        --pc-property-menu-selected: #12345a;
        --pc-property-menu-selected-text: #69b1ff;
        padding: 4px;
        border: 1px solid var(--pc-property-menu-border);
        border-radius: 8px;
        background: var(--pc-property-menu-bg);
        font-family: Avenir, Helvetica, Arial, sans-serif;

        .ant-select-item {
            min-height: 32px;
            padding: 5px 12px;
            border-radius: 4px;
            color: var(--pc-property-menu-text);
            font-size: 0.875rem;
            line-height: 22px;
        }
        .ant-select-item-option-active:not(.ant-select-item-option-disabled) {
            background: var(--pc-property-menu-hover);
        }
        .ant-select-item-option-selected:not(.ant-select-item-option-disabled) {
            background: var(--pc-property-menu-selected);
            color: var(--pc-property-menu-selected-text);
            font-weight: 600;
        }
    }
</style>

<script setup lang="ts">
    import { useInjectEditor } from '../../state';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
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
        control.close();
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

<style lang="less">
    .edit-class-common {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 0;
        max-height: 100%;
        color: var(--pc-property-text, #dce6f5);
    }
    .edit-class-common .edit-class-header {
        box-sizing: border-box;
        display: flex;
        height: 55px;
        flex-shrink: 0;
        align-items: center;
        justify-content: space-between;
        padding: 0 12px;
        border-bottom: 1px solid var(--pc-property-border, #20314a);
        background: var(--pc-property-header, #0b1220);
        cursor: grab;
        user-select: none;
        touch-action: none;
    }
    .edit-class-common .edit-class-title {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--pc-property-text, #dce6f5);
        font-size: 16px;
        font-weight: 700;
    }
    .edit-class-common .pc-property-sync {
        display: grid;
        width: 26px;
        height: 26px;
        padding: 0;
        place-items: center;
        border: 1px solid var(--pc-property-control-border, #2a405d);
        border-radius: 4px;
        background: transparent;
        color: var(--pc-property-text, #dce6f5);
        cursor: pointer;
    }
    .edit-class-common .pc-property-sync:hover:not(:disabled) {
        color: #1677ff;
        border-color: #1677ff;
    }
    .edit-class-common .pc-property-sync:disabled { opacity: 0.4; cursor: not-allowed; }
    .edit-class-common .close {
        color: #9aacbf;
        font-size: 18px;
        cursor: pointer;
    }
    .edit-class-common .close:hover {
        color: #fff;
    }
    .edit-class-common .view-class-wrap {
        overflow-y: auto;
        overflow-x: hidden;
        min-height: 0;
        padding: 16px 12px 16px 12px;
    }
    .edit-class-common .pc-property-field {
        display: flex;
        flex-direction: column;
        min-width: 0;
        margin: 0 0 16px;
        padding: 0;
        border: 0;
        color: var(--pc-property-secondary, #b7c4d7);
        font-size: 14px;
        font-weight: 400;
    }
    .edit-class-common .pc-property-field > span,
    .edit-class-common .pc-property-field > legend {
        margin-bottom: 7px;
        padding: 0;
        border: 0;
        color: inherit;
        font-size: 14px;
        line-height: 22px;
    }
    .edit-class-common .pc-property-field:last-child {
        margin-bottom: 0;
    }
    .edit-class-common .ant-select,
    .edit-class-common .ant-input {
        width: 100% !important;
        font-size: 13px;
    }
    .edit-class-common .ant-select-selector,
    .edit-class-common .ant-input {
        background: var(--pc-property-input, #111c2d) !important;
        border-color: var(--pc-property-control-border, #2a405d) !important;
        border-radius: 4px !important;
        color: var(--pc-property-text, #dce6f5) !important;
    }
    .edit-class-common .ant-input {
        height: 34px;
    }
    .edit-class-common .ant-select-arrow {
        color: var(--pc-property-secondary, #b7c4d7);
    }
    .edit-class-common .ant-radio-wrapper,
    .edit-class-common .ant-checkbox-wrapper {
        display: inline-flex;
        align-items: baseline;
        margin: 0 14px 8px 0;
        color: var(--pc-property-secondary, #b7c4d7);
        font-size: 13px;
        line-height: 1.5714285714;
    }
    // 旧版组件使用行内基线，补齐2D新版的基线占位与控件垂直居中。
    .edit-class-common .ant-radio-wrapper::after,
    .edit-class-common .ant-checkbox-wrapper::after {
        display: inline-block;
        width: 0;
        overflow: hidden;
        content: '\00a0';
    }
    .edit-class-common .ant-radio,
    .edit-class-common .ant-checkbox {
        top: 0;
        align-self: center;
        flex-shrink: 0;
    }
    .edit-class-common .ant-checkbox-group {
        display: inline-flex;
        flex-wrap: wrap;
        column-gap: 8px;
    }
    .edit-class-common .ant-radio-inner,
    .edit-class-common .ant-checkbox-inner {
        width: 16px;
        height: 16px;
        background: var(--pc-property-input, #111c2d);
        border-color: var(--pc-property-control-border, #2a405d);
    }
    .edit-class-common .ant-checkbox-inner {
        border-radius: 4px;
    }
    .edit-class-common .ant-radio-inner {
        border-radius: 50%;
    }
    .edit-class-common .ant-radio-checked .ant-radio-inner,
    .edit-class-common .ant-checkbox-checked .ant-checkbox-inner {
        background: #2f72f6;
        border-color: #2f72f6;
    }
    // 2D单选点为6px白点；通过同样的16px伪元素缩放，避免旧版8px蓝点。
    .edit-class-common .ant-radio-inner::after {
        top: 50%;
        left: 50%;
        width: 16px;
        height: 16px;
        margin-top: -8px;
        margin-left: -8px;
        background: #fff;
    }
    .edit-class-common .ant-radio-checked .ant-radio-inner::after {
        transform: scale(0.375);
    }
    .edit-class-common .ant-checkbox-inner::after {
        left: 21.5%;
    }
    .edit-class-common .ant-radio-wrapper:hover .ant-radio-inner,
    .edit-class-common .ant-checkbox-wrapper:hover .ant-checkbox-inner {
        border-color: #2f72f6;
    }
    .edit-class-common .ant-radio-input:focus-visible + .ant-radio-inner,
    .edit-class-common .ant-checkbox-input:focus-visible + .ant-checkbox-inner {
        outline: 2px solid #69a9ff;
        outline-offset: 1px;
    }
    // 审核只读仍保留2D的文字色和选中回显，不改变底层disabled行为。
    .edit-class-common .ant-radio-wrapper-disabled span,
    .edit-class-common .ant-checkbox-wrapper-disabled span {
        color: var(--pc-property-secondary, #b7c4d7);
    }
    .edit-class-common .ant-radio-disabled .ant-radio-inner,
    .edit-class-common .ant-checkbox-disabled .ant-checkbox-inner {
        border-color: var(--pc-property-control-border, #2a405d) !important;
    }
    .edit-class-common .ant-radio-disabled.ant-radio-checked .ant-radio-inner,
    .edit-class-common .ant-checkbox-disabled.ant-checkbox-checked .ant-checkbox-inner {
        border-color: #2f72f6 !important;
    }
    .edit-class-common .ant-radio-disabled.ant-radio-checked .ant-radio-inner::after {
        background: #fff;
    }
    .edit-class-common .ant-checkbox-disabled.ant-checkbox-checked .ant-checkbox-inner::after {
        border-color: #fff;
    }
    .edit-class-common .qc-object-section {
        margin-top: 16px;
        line-height: normal;
    }
    .edit-class-common .qc-object-section .pc-property-field > span,
    .edit-class-common .qc-object-section .pc-property-field > legend {
        line-height: normal;
    }
    .edit-class-common .qc-object-section .pc-property-field > legend {
        margin-bottom: 8px;
    }
    .edit-class-common .pc-object-comment-divider {
        height: 1px;
        margin: 0 -16px 14px;
        background: var(--pc-property-control-border, #2a405d);
    }
    .edit-class-common .pc-object-comment-header {
        margin-bottom: 16px;
        color: var(--pc-property-text, #dce6f5);
        font-size: 16px;
    }
    .edit-class-common textarea.ant-input {
        height: auto;
        min-height: 34px;
        resize: vertical;
    }
    .edit-class-common textarea.ant-input::placeholder {
        color: #8798b1;
    }
    .edit-class-common .pc-object-comment-footer {
        flex-shrink: 0;
        padding: 14px 12px 14px 12px;
        border-top: 1px solid var(--pc-property-border, #20314a);
        background: var(--pc-property-header, #0b1220);
    }
    .edit-class-common .pc-object-comment-save {
        width: 100%;
        height: 34px;
        border: 1px solid #1677ff;
        border-radius: 4px;
        background: #1677ff;
        color: #fff;
        cursor: pointer;
        font-family: inherit;
        font-size: 14px;
        font-weight: 600;
    }
    .edit-class-common .pc-object-comment-save:hover:not(:disabled) {
        background: #4096ff;
    }
    .edit-class-common .pc-object-comment-save:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
</style>
