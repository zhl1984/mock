<template>
    <a-modal
        :visible="visible"
        :title="$$('setting_label_settings')"
        :width="640"
        centered
        :mask-closable="false"
        wrap-class-name="designer-modal pc-label-display-modal"
        :cancel-text="$$('setting_cancel')"
        :ok-text="$$('setting_confirm')"
        @cancel="emit('close')"
        @ok="handleConfirm"
    >
        <template #closeIcon><CloseCircleOutlined /></template>
        <div class="pc-label-display-settings">
            <div
                class="plds-labels"
                role="tablist"
                aria-orientation="vertical"
                :aria-label="$$('setting_label_list')"
            >
                <button
                    v-for="tab in tabs"
                    :id="`plds-label-${tab.key}`"
                    :key="tab.key"
                    type="button"
                    role="tab"
                    class="plds-label"
                    :class="{ 'plds-label--selected': selectedClass === tab.key }"
                    :aria-selected="selectedClass === tab.key"
                    aria-controls="plds-properties"
                    @click="selectedClass = tab.key"
                    >{{ tab.name }}</button
                >
            </div>
            <div
                id="plds-properties"
                class="plds-properties"
                role="tabpanel"
                :aria-labelledby="`plds-label-${selectedClass}`"
            >
                <template v-if="selectedClass === 'general'">
                    <a-checkbox v-model:checked="draft.showAttributeNames">{{
                        $$('setting_attribute_names')
                    }}</a-checkbox>
                    <a-checkbox
                        v-for="field in commonOptions"
                        :key="field"
                        :checked="draft.commonFields.includes(field)"
                        @change="toggleCommonField(field)"
                        >{{ getLabelFieldName(editor, field) }}</a-checkbox
                    >
                </template>
                <template v-else>
                    <a-checkbox
                        v-for="field in CUSTOM_LABEL_FIELDS"
                        :key="field"
                        :checked="selectedFields.includes(field)"
                        @change="toggleCustomField(field)"
                        >{{ getLabelFieldName(editor, field) }}</a-checkbox
                    >
                </template>
            </div>
        </div>
    </a-modal>
</template>

<script setup lang="ts">
    import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
    import { StatusType } from 'pc-editor';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';
    import {
        COMMON_LABEL_FIELDS,
        CUSTOM_LABEL_FIELDS,
        getLabelDisplaySettings,
        cloneLabelDisplaySettings,
        getLabelFieldName,
        type CommonLabelField,
        type CustomLabelField,
    } from '../../common/labelDisplay';

    const props = defineProps<{ visible: boolean }>();
    const emit = defineEmits<{ (event: 'close'): void }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const settings = getLabelDisplaySettings(editor);
    const commonOptions = computed(() =>
        COMMON_LABEL_FIELDS.filter(
            (field) => field !== 'trackId' || (editor.state.isSeriesFrame && editor.state.config.showTimeline),
        ),
    );
    const draft = ref(cloneLabelDisplaySettings(settings));
    const selectedClass = ref('general');
    const tabs = computed(() => [
        { key: 'general', name: $$('setting_general') },
        ...editor.state.classTypes.map((item) => ({ key: item.id, name: item.label || item.name })),
    ]);
    const selectedFields = computed(() => draft.value.classFields[selectedClass.value] ?? []);
    let previousStatus = StatusType.Default;
    /** 弹窗内按键只作用于浮层，防止 Esc 取消画布选择或 M 切换标签。 */
    function handleModalKeydown(event: KeyboardEvent): void {
        if (!props.visible || event.key === 'Tab') return;
        event.stopPropagation();
        if (event.key === 'Escape') {
            event.preventDefault();
            emit('close');
        }
    }
    onMounted(() => document.addEventListener('keydown', handleModalKeydown, true));
    onBeforeUnmount(() => {
        document.removeEventListener('keydown', handleModalKeydown, true);
        if (props.visible && editor.state.status === StatusType.Modal)
            editor.state.status = previousStatus;
    });
    // Only confirmed drafts reach the canvas; modal state blocks background edit shortcuts.
    watch(
        () => props.visible,
        (visible) => {
            if (visible) {
                draft.value = cloneLabelDisplaySettings(settings);
                selectedClass.value = 'general';
                editor.actionManager.stopCurrentAction();
                previousStatus = editor.state.status;
                editor.state.status = StatusType.Modal;
            } else if (editor.state.status === StatusType.Modal) {
                editor.state.status = previousStatus;
            }
        },
    );

    /** General fields affect every class without overwriting its own custom-property choices. */
    function toggleCommonField(field: CommonLabelField): void {
        const values = draft.value.commonFields;
        draft.value.commonFields = values.includes(field)
            ? values.filter((value) => value !== field)
            : [...values, field];
    }

    /** Retain each class draft independently when the user switches left-hand tabs. */
    function toggleCustomField(field: CustomLabelField): void {
        const values = selectedFields.value;
        draft.value.classFields[selectedClass.value] = values.includes(field)
            ? values.filter((value) => value !== field)
            : [...values, field];
    }

    /** Apply once, redraw every existing label view and keep annotation/save history unchanged. */
    function handleConfirm(): void {
        Object.assign(settings, cloneLabelDisplaySettings(draft.value));
        editor.pc.render();
        emit('close');
    }
</script>

<style scoped lang="less">
    .pc-label-display-settings {
        display: grid;
        grid-template-columns: minmax(120px, 180px) minmax(0, 1fr);
        min-height: 260px;
        color: var(--wdm-text);
    }
    .plds-labels {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding-right: 16px;
        border-right: 1px solid var(--wdm-border);
    }
    .plds-label {
        min-height: 36px;
        padding: 6px 12px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--wdm-secondary);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .plds-label:hover,
    .plds-label--selected {
        background: color-mix(in srgb, var(--wdm-primary) 16%, transparent);
        color: var(--wdm-hover);
    }
    .plds-label:focus-visible {
        outline: 1px solid var(--wdm-primary);
    }
    .plds-properties {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 16px;
        padding: 8px 0 8px 24px;
        overflow-wrap: anywhere;
    }
    .plds-properties :deep(.ant-checkbox-wrapper) {
        margin: 0;
        color: var(--wdm-secondary);
        font-family: inherit;
    }
    .plds-properties :deep(.ant-checkbox-inner) {
        border-color: var(--wdm-control);
        background: var(--wdm-input);
    }
    .plds-properties :deep(.ant-checkbox-checked .ant-checkbox-inner) {
        border-color: var(--wdm-primary);
        background: var(--wdm-primary);
    }
    @media (max-width: 480px) {
        .pc-label-display-settings {
            grid-template-columns: 100px minmax(0, 1fr);
        }
        .plds-labels {
            padding-right: 8px;
        }
        .plds-properties {
            padding-left: 16px;
        }
    }
</style>
