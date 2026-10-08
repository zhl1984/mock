<template>
    <a-tooltip trigger="click" placement="right" overlayClassName="tool-menu-popover">
        <template #title>
            <slot name="content"></slot>
        </template>
        <slot></slot>
    </a-tooltip>
</template>

<style lang="less">
    .tool-menu-popover {
        max-width: none;

        .ant-tooltip-arrow {
            display: none;
        }

        .ant-tooltip-inner {
            padding: 0;
            color: #dce8f7;
            background: #101826;
            border: 1px solid #233650;
            border-radius: 8px;
            box-shadow: 0 14px 32px rgba(0, 0, 0, 0.36);
        }
    }
</style>
