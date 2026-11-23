<template>
    <button
        :class="utility ? 'awt-button font-md' : 'iaw-header-icon'"
        :disabled="disabled || loading"
        type="button"
        :title="title"
        :aria-label="title"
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
            utility?: boolean;
            loading?: boolean;
        }>(),
        {
            label: '',
            disabled: false,
            utility: false,
            loading: false,
        },
    );

    defineEmits<{
        (e: 'click'): void;
    }>();
</script>
