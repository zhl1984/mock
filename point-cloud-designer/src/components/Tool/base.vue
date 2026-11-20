<template>
    <div class="pc-editor-tool"><slot name="tool" /></div>
    <div class="pc-editor-tool tool-bottom">
        <a-popover
            v-model:visible="settingsOpen"
            trigger="click"
            placement="rightBottom"
            overlayClassName="pc-workbench-settings-popover"
            :overlayStyle="settingsStyle"
        >
            <template #content
                ><div @wheel.stop
                    ><Setting :config="config" @label-settings="openLabelSettings" /></div
            ></template>
            <button
                ref="trigger"
                type="button"
                class="pc-settings-trigger"
                :class="{ 'pc-settings-trigger--active': settingsOpen }"
                :title="$$('setting_workspace')"
                :aria-label="$$('setting_workspace')"
                :aria-expanded="settingsOpen"
                aria-haspopup="dialog"
            >
                <svg
                    width="21"
                    height="21"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    aria-hidden="true"
                >
                    <path d="M2 5h5m4 0h11M2 12h12m4 0h4M2 19h3m4 0h13" />
                    <circle cx="9" cy="5" r="2" />
                    <circle cx="16" cy="12" r="2" />
                    <circle cx="7" cy="19" r="2" />
                </svg>
            </button>
        </a-popover>
    </div>
    <LabelDisplaySettings :visible="labelSettingsOpen" @close="labelSettingsOpen = false" />
</template>
<script setup lang="ts">
    import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
    import { useSettingsPopoverPosition } from '../../../../src/views/image-annotation-workbench/useSettingsPopoverPosition';
    import { useInjectEditor } from '../../state';
    import Setting from './Setting.vue';
    import LabelDisplaySettings from './LabelDisplaySettings.vue';
    import type { IConfig } from './useTool';
    import * as locale from './lang';
    defineProps<{ config?: IConfig }>();
    const $$ = useInjectEditor().bindLocale(locale);
    const settingsOpen = ref(false);
    const labelSettingsOpen = ref(false);
    /** 配置弹窗独立于设置浮层，关闭浮层后仍保留草稿。 */
    function openLabelSettings(): void {
        settingsOpen.value = false;
        labelSettingsOpen.value = true;
    }
    const trigger = ref<HTMLButtonElement>();
    const { style: settingsStyle, update: updateSettingsPosition } = useSettingsPopoverPosition(
        trigger,
        () => trigger.value?.closest('.content-container')?.querySelector('.main-container'),
        () => trigger.value?.closest('.tool-container'),
        0.75,
    );
    // 再次打开时重算锚点，避免宿主平移后沿用旧的坐标。
    watch(settingsOpen, (open) => {
        if (open) updateSettingsPosition();
    });
    /** 与2D一致，Esc关闭浮层并将键盘焦点返回触发按钮。 */
    function handleEscape(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || !settingsOpen.value) return;
        event.preventDefault();
        settingsOpen.value = false;
        trigger.value?.focus();
    }
    onMounted(() => {
        updateSettingsPosition();
        document.addEventListener('keydown', handleEscape);
    });
    onBeforeUnmount(() => {
        document.removeEventListener('keydown', handleEscape);
    });
</script>
<style lang="less">
    .pc-editor-tool {
        display: flex;
        flex-direction: column;
        align-items: center;

        .item {
            width: 36px;
            height: 36px;
            font-size: 12px;
            border: 1px solid transparent;
            border-radius: 8px;
            background: transparent;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            color: #a7b5c9;
            cursor: pointer;
            padding: 0;
            margin-bottom: 10px;
            .title {
                display: none;
            }

            .anticon,
            .iconfont {
                font-size: 21px;
            }

            &:disabled {
                color: #4f5d72;
            }

            &:hover {
                background: #101c2d;
                border-color: #1e3b5d;
            }
            &.active {
                background: #2f72f6;
                border-color: #2f72f6;
                color: #ffffff;
            }
        }
    }

    .tool-bottom {
        position: absolute;
        bottom: 8px;
        left: 0px;
        right: 0px;
        height: auto;
        flex-direction: column-reverse;
    }

    .pc-settings-trigger {
        box-sizing: border-box;
        display: grid;
        width: 36px;
        height: 36px;
        place-items: center;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: #a7b5c9;
        cursor: pointer;
    }
    .pc-settings-trigger:hover,
    .pc-settings-trigger:focus-visible,
    .pc-settings-trigger.pc-settings-trigger--active {
        background: rgb(22 119 255 / 12%);
        color: #1677ff;
    }
    .pc-workbench-settings-popover {
        --pc-settings-bg: #0f1726;
        --pc-settings-border: #20314a;
        // 覆盖浮层默认 top；缩放时跟随工作区底边，时间轴开关不改变面板位置。
        position: fixed !important;
        top: auto !important;
        left: var(--wsp-left) !important;
        right: auto !important;
        bottom: var(--wsp-bottom) !important;
        padding: 0 !important;
        color: #dce6f5;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        font-size: 14px;
        line-height: 22px;
    }
    .pc-workbench-settings-popover .ant-popover-inner {
        position: relative;
        box-sizing: border-box;
        width: min(280px, calc(100vw - var(--wsp-left, 72px) - 12px));
        max-height: var(--wsp-height);
        border: 1px solid var(--pc-settings-border);
        border-radius: 8px;
        background: var(--pc-settings-bg);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
    }
    .pc-workbench-settings-popover .ant-popover-inner-content {
        box-sizing: border-box;
        // Popover内部另有包装层，直接以面板高度限位，不依赖百分比高度传递。
        max-height: calc(var(--wsp-height) - 2px);
        padding: 0;
        overflow-y: auto;
        overflow-x: hidden;
        overscroll-behavior: contain;
        scrollbar-width: none;
        border-radius: inherit;
        color: inherit;
    }
    .pc-workbench-settings-popover .ant-popover-inner-content::-webkit-scrollbar {
        display: none;
    }
    .pc-workbench-settings-popover .ant-popover-arrow {
        display: none;
    }
    // 箭头留在滚动区外，沿用立体框面板的双三角尺寸和边框。
    .pc-workbench-settings-popover .ant-popover-inner::before,
    .pc-workbench-settings-popover .ant-popover-inner::after {
        position: absolute;
        top: calc(100% - var(--wsp-arrow-bottom, 24px));
        left: calc(-1 * var(--wsp-arrow-width, 12px));
        width: 0;
        height: 0;
        content: '';
        transform: translateY(-50%);
        border-top: 10px solid transparent;
        border-bottom: 10px solid transparent;
        border-right: var(--wsp-arrow-width, 12px) solid var(--pc-settings-border);
        pointer-events: none;
    }
    .pc-workbench-settings-popover .ant-popover-inner::after {
        left: calc(1px - var(--wsp-arrow-width, 12px));
        border-top-width: 9px;
        border-bottom-width: 9px;
        border-right-color: var(--pc-settings-bg);
    }
</style>
