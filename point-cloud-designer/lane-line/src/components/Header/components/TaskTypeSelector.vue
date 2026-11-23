<template>
    <a-select
        class="task-type-selector"
        :value="modelValue"
        :disabled="disabled"
        :options="options"
        size="small"
        @change="onChange"
    />
</template>

<script setup lang="ts">
    import type { DemoTaskType } from '../../../common/taskProfile';
    import { TASK_PROFILES } from '../../../common/taskProfile';

    defineProps<{
        modelValue: DemoTaskType;
        disabled?: boolean;
    }>();

    const emit = defineEmits<{
        (e: 'update:modelValue', value: DemoTaskType): void;
        (e: 'change', value: DemoTaskType): void;
    }>();

    const options = (['SINGLE_FRAME_3D', 'SEQUENCE_4D'] as DemoTaskType[]).map((id) => ({
        value: id,
        label: TASK_PROFILES[id].label,
    }));

    function onChange(value: DemoTaskType) {
        emit('update:modelValue', value);
        emit('change', value);
    }
</script>

<style lang="less">
    .task-type-selector {
        min-width: 168px;
        max-width: 220px;

        .ant-select-selector {
            height: 30px !important;
            border-color: #1f3552 !important;
            background: #101827 !important;
            color: #c7d3e4 !important;
        }

        .ant-select-selection-item {
            line-height: 28px !important;
            color: #c7d3e4 !important;
        }
    }
</style>
