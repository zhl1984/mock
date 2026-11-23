<template>
    <a-modal
        :visible="open"
        :title="$$('sync-title')"
        wrap-class-name="designer-modal pc-attribute-sync-modal"
        :width="480"
        :mask-closable="false"
        :closable="!busy"
        :keyboard="!busy"
        :ok-text="$$('btn-title-confirm')"
        :cancel-text="$$('btn-title-cancel')"
        :confirm-loading="busy"
        :cancel-button-props="cancelButtonProps"
        centered
        @ok="handleConfirm"
        @cancel="handleCancel"
    >
        <template #closeIcon><CloseCircleOutlined /></template>
        <a-form layout="vertical" class="pas-form">
            <a-form-item
                :label="$$('sync-data')"
                :validate-status="selectionStatus"
                :help="selectionHelp"
            >
                <div class="pas-data">
                    <a-checkbox v-model:checked="size" :disabled="busy">{{
                        $$('sync-size')
                    }}</a-checkbox>
                    <a-checkbox-group
                        v-model:value="attributes"
                        class="pas-attributes"
                        :disabled="busy"
                    >
                        <a-checkbox v-for="field in fields" :key="field.value" :value="field.value">
                            {{ field.label }}
                        </a-checkbox>
                    </a-checkbox-group>
                </div>
            </a-form-item>
            <a-form-item :label="$$('sync-range')" :validate-status="rangeStatus" :help="rangeHelp">
                <div class="pas-range">
                    <a-input-number
                        v-model:value="startFrame"
                        :min="1"
                        :max="totalFrames"
                        :aria-label="$$('sync-start')"
                        :disabled="busy"
                        :controls="false"
                    />
                    <span>{{ $$('sync-to') }}</span>
                    <a-input-number
                        v-model:value="endFrame"
                        :min="1"
                        :max="totalFrames"
                        :aria-label="$$('sync-end')"
                        :disabled="busy"
                        :controls="false"
                    />
                    <span>{{ $$('sync-frame') }}</span>
                </div>
            </a-form-item>
        </a-form>
    </a-modal>
</template>

<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';
    import {
        ATTRIBUTE_SYNC_FIELDS,
        isAttributeSyncRangeValid,
        type AttributeSyncField,
        type AttributeSyncOptions,
    } from '../../common/attributeSync';

    const props = defineProps<{
        open: boolean;
        busy: boolean;
        currentFrame: number;
        totalFrames: number;
    }>();
    const emit = defineEmits<{
        (event: 'cancel'): void;
        (event: 'confirm', options: AttributeSyncOptions): void;
    }>();
    const $$ = useInjectEditor().bindLocale(locale);
    const size = ref(true);
    const attributes = ref<AttributeSyncField[]>([]);
    const startFrame = ref<number | null>(null);
    const endFrame = ref<number | null>(null);
    const attempted = ref(false);
    const cancelButtonProps = computed(() => ({ disabled: props.busy }));
    const fields = computed(() =>
        ATTRIBUTE_SYNC_FIELDS.map((value, index) => ({
            value,
            label: $$(`property-custom-${index + 1}`),
        }))
    );
    const options = computed<AttributeSyncOptions>(() => ({
        size: size.value,
        attributes: [...attributes.value],
        startFrame: startFrame.value ?? NaN,
        endFrame: endFrame.value ?? NaN,
    }));
    const hasSelection = computed(() => size.value || attributes.value.length > 0);
    const rangeValid = computed(() => isAttributeSyncRangeValid(options.value, props.totalFrames));
    const selectionStatus = computed(() =>
        attempted.value && !hasSelection.value ? 'error' : undefined
    );
    const selectionHelp = computed(() =>
        selectionStatus.value ? $$('sync-selection-error') : undefined
    );
    const rangeStatus = computed(() =>
        attempted.value && !rangeValid.value ? 'error' : undefined
    );
    const rangeHelp = computed(() =>
        rangeStatus.value ? $$('sync-range-error', { n: props.totalFrames }) : undefined
    );

    // 每次打开重新取当前帧与完整字段，取消过的配置不会影响下次操作。
    watch(
        () => props.open,
        (open) => {
            if (!open) return;
            size.value = true;
            attributes.value = [...ATTRIBUTE_SYNC_FIELDS];
            startFrame.value = props.currentFrame;
            endFrame.value = props.totalFrames;
            attempted.value = false;
        },
        { immediate: true }
    );

    /** 所有校验通过后才将配置交给当前对象，不在弹窗内写入业务数据。 */
    function handleConfirm(): void {
        attempted.value = true;
        if (props.busy || !hasSelection.value || !rangeValid.value) return;
        emit('confirm', options.value);
    }
    /** 忙碌时阻止取消，避免同一次同步重复提交。 */
    function handleCancel(): void {
        if (!props.busy) emit('cancel');
    }
</script>

<style lang="less">
    .pc-attribute-sync-modal .ant-modal .ant-modal-title {
        font-size: 18px;
        font-weight: 600;
    }
    .pc-attribute-sync-modal .ant-modal .ant-modal-body {
        padding: 24px 12px 24px 12px;
    }
    .pc-attribute-sync-modal .pas-form .ant-form-item {
        margin-bottom: 24px;
    }
    .pc-attribute-sync-modal .pas-form .ant-form-item:last-child {
        margin-bottom: 0;
    }
    .pc-attribute-sync-modal .pas-data {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
    }
    .pc-attribute-sync-modal .pas-data .ant-checkbox-wrapper {
        margin: 0;
        color: var(--wdm-text);
        font: inherit;
    }
    .pc-attribute-sync-modal .pas-attributes {
        display: contents;
    }
    .pc-attribute-sync-modal .ant-checkbox-inner {
        background: var(--wdm-input);
        border-color: var(--wdm-control);
        border-radius: 4px;
    }
    .pc-attribute-sync-modal .ant-checkbox-checked .ant-checkbox-inner {
        background: var(--wdm-primary);
        border-color: var(--wdm-primary);
    }
    .pc-attribute-sync-modal .pas-range {
        display: flex;
        gap: 10px;
        align-items: center;
    }
    .pc-attribute-sync-modal .pas-range .ant-input-number {
        min-width: 0;
        width: 90px;
        flex: 1;
        background: var(--wdm-input);
        border-color: var(--wdm-control);
        border-radius: 4px;
        color: var(--wdm-text);
        font: inherit;
    }
    .pc-attribute-sync-modal .ant-input-number-input {
        height: 30px;
    }
</style>
