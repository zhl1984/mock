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
        min-width: 30px;
        height: 30px;
        padding: 0 7px;
        border: 1px solid transparent;
        border-radius: 6px;
        background: transparent;
        color: #9aa6b8;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        transition:
            color 0.16s ease,
            border-color 0.16s ease,
            background 0.16s ease;

        .anticon,
        .iconfont {
            font-size: 15px;
        }

        &:hover,
        &.active {
            color: #dee5eb;
            border-color: #213f68;
            background: #14243a;
        }

        &:disabled {
            color: #4d5666;
            border-color: transparent;
            background: transparent;
            cursor: not-allowed;
        }
    }

    .header-action-icon__label {
        font-size: 13px;
        white-space: nowrap;
    }
</style>
