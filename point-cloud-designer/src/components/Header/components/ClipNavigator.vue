<template>
    <div class="clip-navigator" :title="titleText">
        <button
            class="clip-navigator__arrow"
            type="button"
            :disabled="disabled || clipIndex <= 0"
            :title="prevTitle"
            @click="$emit('pre')"
        >
            <LeftOutlined />
            <span class="clip-navigator__btn-label">{{ prevLabel }}</span>
        </button>
        <div class="clip-navigator__meta">
            <span class="clip-navigator__index">{{ currentNavLabel }}{{ clipIndex + 1 }}</span>
        </div>
        <button
            class="clip-navigator__arrow"
            type="button"
            :disabled="disabled || clipIndex >= total - 1"
            :title="nextTitle"
            @click="$emit('next')"
        >
            <span class="clip-navigator__btn-label">{{ nextLabel }}</span>
            <RightOutlined />
        </button>
    </div>
</template>

<script setup lang="ts">
    import { computed } from 'vue';
    import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue';

    const props = withDefaults(
        defineProps<{
            clipIndex: number;
            total: number;
            clipName?: string;
            currentNavLabel?: string;
            disabled?: boolean;
            prevTitle?: string;
            nextTitle?: string;
            prevLabel?: string;
            nextLabel?: string;
        }>(),
        {
            clipName: '',
            currentNavLabel: '样本',
            disabled: false,
            prevTitle: '上一段',
            nextTitle: '下一段',
            prevLabel: '上一段',
            nextLabel: '下一段',
        },
    );

    defineEmits<{
        (e: 'pre'): void;
        (e: 'next'): void;
    }>();

    const titleText = computed(() => {
        return `当前${props.currentNavLabel} ${props.clipIndex + 1}`;
    });
</script>

<style lang="less">
    .clip-navigator {
        height: 36px;
        padding: 0 8px;
        border: 1px solid #2f6fad;
        border-radius: 8px;
        background: #13233a;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: #e8f1ff;
        box-shadow: 0 0 0 1px rgba(64, 140, 210, 0.25);
        max-width: 100%;
        flex-shrink: 0;
    }

    .clip-navigator__arrow {
        height: 28px;
        padding: 0 10px;
        border: 1px solid #2a4f78;
        border-radius: 6px;
        background: #1a3354;
        color: #d6e7ff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        cursor: pointer;
        white-space: nowrap;
        transition:
            color 0.16s ease,
            border-color 0.16s ease,
            background 0.16s ease;

        &:hover {
            color: #ffffff;
            border-color: #3b8fd6;
            background: #214872;
        }

        &:disabled {
            color: #5a6b82;
            border-color: #24364f;
            background: #121c2c;
            cursor: not-allowed;
        }
    }

    .clip-navigator__btn-label {
        font-size: 13px;
        font-weight: 600;
        line-height: 1;
    }

    .clip-navigator__meta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 70px;
        padding: 0 6px;
        line-height: 1;
    }

    .clip-navigator__index {
        color: #eef4ff;
        font-size: 13px;
        font-weight: 600;
    }
</style>
