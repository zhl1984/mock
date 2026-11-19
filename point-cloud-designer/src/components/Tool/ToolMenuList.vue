<template>
    <div class="tool-menu-list">
        <div class="tool-menu-list__title">{{ title }}</div>
        <div class="tool-menu-list__body">
            <slot></slot>
        </div>
    </div>
</template>

<script setup lang="ts">
    defineProps<{
        title: string;
    }>();
</script>

<style lang="less">
    .tool-menu-list {
        min-width: 176px;
        padding: 10px 12px 10px 12px;
        color: #dce8f7;
        background: #101826;
        border-radius: 8px;

        &__title {
            padding: 0 0 8px;
            margin-bottom: 6px;
            font-size: 14px;
            font-weight: 600;
            line-height: 20px;
            color: #ffffff;
            border-bottom: 1px solid #22334a;
        }

        &__body {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        &__item {
            display: flex;
            align-items: center;
            gap: 8px;
            width: 100%;
            min-height: 34px;
            padding: 0 10px;
            color: #c6d4e5;
            text-align: left;
            cursor: pointer;
            background: transparent;
            border: 1px solid transparent;
            border-radius: 6px;

            &:hover {
                color: #ffffff;
                background: #12375f;
                border-color: #2e8cf0;
            }

            &.disabled,
            &:disabled {
                color: #56667b;
                cursor: not-allowed;
                background: transparent;
                border-color: transparent;
            }

            .anticon,
            .iconfont {
                font-size: 14px;
            }
        }
    }
</style>
