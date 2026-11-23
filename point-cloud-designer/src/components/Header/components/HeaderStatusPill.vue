<template>
    <div class="header-status-pill iaw-status font-base" :class="`header-status-pill--${tone}`" :title="title || label">
        <span v-if="dot" class="header-status-pill__dot iaw-status-dot" :class="dotClasses[tone]"></span>
        <span class="iaw-status-label">{{ label }}</span>
    </div>
</template>

<script setup lang="ts">
    const dotClasses = {
        default: undefined,
        warning: undefined,
        success: 'iaw-status-dot--saved',
        info: 'iaw-status-dot--saving',
        danger: 'iaw-status-dot--failed',
    };

    withDefaults(
        defineProps<{
            label: string;
            title?: string;
            tone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
            dot?: boolean;
        }>(),
        {
            title: '',
            tone: 'default',
            dot: false,
        },
    );
</script>
