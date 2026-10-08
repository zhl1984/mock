<template>
    <div class="header-status-pill" :class="`header-status-pill--${tone}`" :title="title || label">
        <span v-if="dot" class="header-status-pill__dot"></span>
        <span class="header-status-pill__label">{{ label }}</span>
    </div>
</template>

<script setup lang="ts">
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

<style lang="less">
    .header-status-pill {
        max-width: 210px;
        height: 30px;
        padding: 0 12px;
        border: 1px solid #1f3552;
        border-radius: 7px;
        background: #101827;
        color: #aeb9ca;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 13px;
        line-height: 1;
        white-space: nowrap;
    }

    .header-status-pill__label {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .header-status-pill__dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: currentColor;
        flex: 0 0 auto;
    }

    .header-status-pill--success {
        border-color: #1c5f3b;
        background: #102418;
        color: #50c878;
    }

    .header-status-pill--warning {
        border-color: #61451a;
        background: #271c0d;
        color: #f5a623;
    }

    .header-status-pill--danger {
        border-color: #643033;
        background: #2a1215;
        color: #e65a5a;
    }

    .header-status-pill--info {
        border-color: #1d4a78;
        background: #102235;
        color: #7eb6ff;
    }
</style>
