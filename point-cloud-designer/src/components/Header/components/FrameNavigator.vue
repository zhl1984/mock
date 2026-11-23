<template>
    <div class="iaw-samples">
        <button
            class="font-sm"
            type="button"
            :disabled="disabled || frameIndex <= 0"
            :title="prevTitle"
            @click="$emit('pre')"
        >
            <LeftOutlined />
        </button>
        <a-input-number
            class="iaw-sample-input frame-navigator__input font-base"
            :disabled="disabled"
            :value="value"
            size="small"
            :min="1"
            :max="total"
            :step="1"
            @change="$emit('change', $event)"
            @blur="$emit('blur')"
        />
        <span class="iaw-sample-total font-base">/ {{ total }}</span>
        <button
            class="font-sm"
            type="button"
            :disabled="disabled || frameIndex >= total - 1"
            :title="nextTitle"
            @click="$emit('next')"
        >
            <RightOutlined />
        </button>
    </div>
</template>

<script setup lang="ts">
    import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue';

    withDefaults(
        defineProps<{
            frameIndex: number;
            total: number;
            value: number;
            disabled?: boolean;
            prevTitle?: string;
            nextTitle?: string;
        }>(),
        {
            disabled: false,
            prevTitle: '上一帧',
            nextTitle: '下一帧',
        },
    );

    defineEmits<{
        (e: 'pre'): void;
        (e: 'next'): void;
        (e: 'change', value: number | string): void;
        (e: 'blur'): void;
    }>();
</script>

<style scoped lang="less">
// Ant 2 nests the number input; let it fill the shared navigator field.
.frame-navigator__input {
    padding: 0;
    :deep(.ant-input-number-input) {
        height: 100%;
        color: inherit;
        font: inherit;
        text-align: center;
    }
    :deep(.ant-input-number-handler-wrap) {
        display: none;
    }
}
</style>
