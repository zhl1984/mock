<template>
    <div class="frame-navigator">
        <button
            class="frame-navigator__arrow"
            type="button"
            :disabled="disabled || frameIndex <= 0"
            :title="prevTitle"
            @click="$emit('pre')"
        >
            <LeftOutlined />
        </button>
        <div class="frame-navigator__input">
            <a-input-number
                :disabled="disabled"
                :value="value"
                size="small"
                :min="1"
                :max="total"
                :step="1"
                @change="$emit('change', $event)"
                @blur="$emit('blur')"
            />
            <span class="frame-navigator__total">/ {{ total }}</span>
        </div>
        <button
            class="frame-navigator__arrow"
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

<style lang="less">
    .frame-navigator {
        height: 34px;
        padding: 0 8px;
        border: 1px solid #21304a;
        border-radius: 8px;
        background: #0f1726;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: #dce6f5;
        box-shadow: inset 0 0 0 1px rgba(62, 95, 143, 0.12);
    }

    .frame-navigator__arrow {
        width: 26px;
        height: 26px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 6px;
        background: transparent;
        color: #91a4bf;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition:
            color 0.16s ease,
            border-color 0.16s ease,
            background 0.16s ease;

        &:hover {
            color: #ffffff;
            border-color: #2869aa;
            background: #163354;
        }

        &:disabled {
            color: #485366;
            border-color: transparent;
            background: transparent;
            cursor: not-allowed;
        }
    }

    .frame-navigator__input {
        display: inline-flex;
        align-items: center;
        gap: 8px;

        .ant-input-number {
            width: 56px;
            border-color: #2a405d;
            border-radius: 6px;
            background: #111c2d;
            color: #eef4ff;
        }

        .ant-input-number-input {
            text-align: center;
            color: #eef4ff;
            font-size: 15px;
            font-weight: 600;
        }

        .ant-input-number-handler-wrap {
            display: none;
        }
    }

    .frame-navigator__total {
        min-width: 40px;
        color: #8391a7;
        font-size: 14px;
    }
</style>
