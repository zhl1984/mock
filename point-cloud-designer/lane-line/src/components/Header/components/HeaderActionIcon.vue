<template>
    <button
        class="header-action-icon"
        :class="{ active, loading }"
        :disabled="disabled || loading"
        type="button"
        :title="title"
        @click="$emit('click')"
    >
        <slot name="icon"></slot>
        <span v-if="label" class="header-action-icon__label">{{ label }}</span>
    </button>
</template>

<script setup lang="ts">
    withDefaults(
        defineProps<{
            title: string;
            label?: string;
            disabled?: boolean;
            active?: boolean;
            loading?: boolean;
        }>(),
        {
            label: '',
            disabled: false,
            active: false,
            loading: false,
        },
    );

    defineEmits<{
        (e: 'click'): void;
    }>();
</script>

<style lang="less">
    .header-action-icon {
        width: 30px;
        height: 30px;
        padding: 0;
        box-sizing: border-box;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #111c2d;
        color: #b7c4d7;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        transition:
            color 0.16s ease,
            border-color 0.16s ease,
            background 0.16s ease;

        .anticon,
        .iconfont {
            font-size: 16px;
        }

        &:hover:not(:disabled),
        &:focus-visible,
        &.active {
            color: #3c89e8;
            border-color: #1668dc;
            background: #111c2d;
        }

        &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
    }
</style>
