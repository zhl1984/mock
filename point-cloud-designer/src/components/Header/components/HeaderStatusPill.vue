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
        padding: 0;
        color: var(--pc-header-text, #b7c4d7);
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 12px;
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
        background: var(--pc-header-status-dot, #e6a325);
        box-shadow: 0 0 7px var(--pc-header-status-glow, rgba(230, 163, 37, 0.7));
        flex: 0 0 auto;
    }

    .header-status-pill--success {
        --pc-header-status-dot: #1668dc;
        --pc-header-status-glow: rgba(22, 104, 220, 0.7);
    }

    .header-status-pill--warning {
        --pc-header-status-dot: #e6a325;
        --pc-header-status-glow: rgba(230, 163, 37, 0.7);
    }

    .header-status-pill--danger {
        --pc-header-status-dot: #e65a5a;
        --pc-header-status-glow: rgba(230, 90, 90, 0.7);
    }

    .header-status-pill--info {
        --pc-header-status-dot: #1668dc;
        --pc-header-status-glow: rgba(22, 104, 220, 0.7);
    }
</style>
