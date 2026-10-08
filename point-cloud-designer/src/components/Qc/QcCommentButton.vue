<template>
    <button
        type="button"
        class="qc-comment-btn"
        :class="{ 'is-primary': primary, 'is-ghost': !primary }"
        :disabled="disabled"
        :title="title || label"
        @click="$emit('click')"
    >
        {{ label }}
    </button>
</template>

<script setup lang="ts">
    withDefaults(
        defineProps<{
            label: string;
            title?: string;
            disabled?: boolean;
            primary?: boolean;
        }>(),
        {
            disabled: false,
            primary: true,
        },
    );

    defineEmits<{ (e: 'click'): void }>();
</script>

<style lang="less" scoped>
    .qc-comment-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 30px;
        padding: 0 12px;
        border-radius: 7px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
        border: 1px solid transparent;
        transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;

        &:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }

        &.is-primary {
            background: #c45c26;
            border-color: #e07a3d;
            color: #fff7f0;

            &:hover:not(:disabled) {
                background: #d4682e;
            }
        }

        &.is-ghost {
            background: #101827;
            border-color: #2a4a72;
            color: #9ec5ff;

            &:hover:not(:disabled) {
                border-color: #3d6ea8;
                color: #c8e0ff;
            }
        }
    }
</style>
