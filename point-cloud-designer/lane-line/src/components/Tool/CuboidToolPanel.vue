<template>
    <Teleport to=".content-container">
        <section
            ref="panel"
            class="cuboid-tool-panel"
            :style="panelStyle"
            role="dialog"
            :aria-label="$$('cuboid_panel_title')"
            @pointerdown.stop
            @wheel.stop
        >
            <div class="ctp-content">
                <h3>{{ $$('cuboid_panel_title') }}</h3>
                <label class="ctp-label" for="ctp-label-select">{{
                    $$('cuboid_panel_label')
                }}</label>
                <a-select
                    id="ctp-label-select"
                    class="ctp-select"
                    :value="label"
                    :disabled="blocked"
                    :getPopupContainer="popupContainer"
                    dropdownClassName="ctp-dropdown"
                    @change="handleLabelChange"
                >
                    <a-select-option v-for="option in labels" :key="option.id" :value="option.id">
                        <span class="ctp-option"
                            ><span class="ctp-dot" :style="{ backgroundColor: option.color }" />{{
                                option.label || option.name
                            }}</span
                        >
                    </a-select-option>
                </a-select>
                <span id="ctp-method-label" class="ctp-label">{{ $$('cuboid_panel_method') }}</span>
                <a-radio-group
                    class="ctp-methods"
                    :value="method"
                    :disabled="blocked || !label"
                    aria-labelledby="ctp-method-label"
                    @change="handleMethodChange"
                >
                    <a-radio-button value="STANDARD">{{
                        $$('cuboid_panel_manual')
                    }}</a-radio-button>
                    <a-radio-button value="AI">{{ $$('cuboid_panel_auto') }}</a-radio-button>
                </a-radio-group>
            </div>
        </section>
    </Teleport>
</template>

<script setup lang="ts">
    import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
    import type { RadioChangeEvent } from 'ant-design-vue';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';

    const props = defineProps<{
        anchor?: HTMLElement;
        label: string;
        method: 'STANDARD' | 'AI';
        blocked: boolean;
    }>();
    const emit = defineEmits<{
        (event: 'close'): void;
        (event: 'label-change', value: string): void;
        (event: 'method-change', value: 'STANDARD' | 'AI'): void;
    }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const labels = computed(() => editor.state.classTypes);
    const panel = ref<HTMLElement>();
    const panelStyle = ref<Record<string, string>>();
    let observer: ResizeObserver | undefined;

    /** 面板贴齐中央卡片左边缘，箭头对齐真实工具中心并限定在工作区内。 */
    function updatePosition() {
        const element = panel.value;
        const area = element?.parentElement;
        const anchor = props.anchor?.getBoundingClientRect();
        if (!element || !area || !anchor) return;
        const bounds = area.getBoundingClientRect();
        const toolbar = props.anchor?.closest('.tool-container')?.getBoundingClientRect();
        const left = (toolbar?.right ?? anchor.right) - bounds.left + 10;
        const height = element.offsetHeight;
        const center = anchor.top + anchor.height / 2 - bounds.top;
        // 小窗口限制内部滚动高度，标题和绘制方式仍可访问。
        const top = Math.max(0, Math.min(center - height / 2, bounds.height - height));
        panelStyle.value = {
            left: `${left}px`,
            top: `${top}px`,
            maxWidth: `${Math.max(0, bounds.width - left)}px`,
            '--ctp-max-height': `${Math.max(0, bounds.height - top - 2)}px`,
            '--ctp-arrow-top': `${Math.max(12, Math.min(height - 12, center - top))}px`,
        };
    }

    /** 将下拉菜单挂在面板内部，选择标签不会触发外部关闭。 */
    function popupContainer(trigger: HTMLElement): HTMLElement {
        return panel.value || trigger;
    }

    /** 只透传现有类别ID，不直接写入父组件或画布对象。 */
    function handleLabelChange(value: string) {
        emit('label-change', value);
    }

    /** 原绘制动作只接受两种方式，其他单选值不透传。 */
    function handleMethodChange(event: RadioChangeEvent) {
        const value = event.target.value;
        if (value === 'STANDARD' || value === 'AI') emit('method-change', value);
    }

    /** 工具本身负责重复点击开关；画布与其他面板点击只收起浮层。 */
    function handleOutside(event: PointerEvent) {
        const target = event.target;
        if (
            !(target instanceof Node) ||
            panel.value?.contains(target) ||
            props.anchor?.contains(target)
        )
            return;
        emit('close');
    }

    /** Esc收起配置，原工作台快捷键继续负责取消绘制。 */
    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') emit('close');
    }

    onMounted(() => {
        updatePosition();
        observer = new ResizeObserver(updatePosition);
        if (panel.value) observer.observe(panel.value);
        if (panel.value?.parentElement) observer.observe(panel.value.parentElement);
        window.addEventListener('resize', updatePosition);
        document.addEventListener('pointerdown', handleOutside);
        document.addEventListener('keydown', handleKeydown);
    });
    // 浮层反复开关时释放监听，不累积ResizeObserver或全局指针事件。
    onBeforeUnmount(() => {
        observer?.disconnect();
        window.removeEventListener('resize', updatePosition);
        document.removeEventListener('pointerdown', handleOutside);
        document.removeEventListener('keydown', handleKeydown);
    });
</script>

<style scoped lang="less">
    // 颜色与2D面板保持一致；浮层覆盖中央卡片，不参与画布尺寸计算。
    .cuboid-tool-panel {
        --ctp-bg: #0f1726;
        --ctp-border: #2a405d;
        position: absolute;
        z-index: 30;
        box-sizing: border-box;
        width: 280px;
        border: 1px solid var(--ctp-border);
        border-radius: 8px;
        background: var(--ctp-bg);
        color: #dce6f5;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
        text-align: left;
        font-size: 14px;
    }
    // 两个三角形叠成带细边框的指向箭头，跨过10px卡片间隔。
    .cuboid-tool-panel::before,
    .cuboid-tool-panel::after {
        position: absolute;
        top: var(--ctp-arrow-top, 32px);
        left: -10px;
        width: 0;
        height: 0;
        content: '';
        transform: translateY(-50%);
        border-top: 10px solid transparent;
        border-bottom: 10px solid transparent;
        border-right: 10px solid var(--ctp-border);
        pointer-events: none;
    }
    .cuboid-tool-panel::after {
        left: -9px;
        border-top-width: 9px;
        border-bottom-width: 9px;
        border-right-color: var(--ctp-bg);
    }
    // 主体单独滚动，箭头保留在外层避免被圆角或overflow裁掉。
    .ctp-content {
        display: flex;
        flex-direction: column;
        gap: 12px;
        max-height: var(--ctp-max-height);
        padding: 12px;
        overflow-y: auto;
        border-radius: inherit;
    }
    .ctp-content h3 {
        margin: -12px -12px 0;
        padding: 12px;
        border-bottom: 1px solid var(--iaw-card-border, #20314a);
        color: inherit;
        font-size: 16px;
        font-weight: 700;
        line-height: 22px;
    }
    .ctp-label {
        font-size: 14px;
        font-weight: 400;
        line-height: 20px;
    }
    .ctp-select {
        width: 100%;
        font-size: 13px;
    }
    // 选择框显示类别色点，沿用真实标签配置而不是按行号赋色。
    .ctp-option {
        display: inline-flex;
        align-items: center;
        gap: 8px;
    }
    .ctp-dot {
        width: 8px;
        height: 8px;
        flex: 0 0 8px;
        border-radius: 50%;
    }
    .ctp-select :deep(.ant-select-selector) {
        background: #111c2d;
        border-color: var(--ctp-border);
        border-radius: 4px;
        color: #dce6f5;
        box-shadow: none !important;
    }
    .ctp-select :deep(.ant-select-arrow) {
        color: #8798b1;
    }
    // 两项平分可用宽度，按钮边界与标签选择框对齐。
    .ctp-methods {
        display: flex;
    }
    .ctp-methods :deep(.ant-radio-button-wrapper) {
        flex: 1;
        padding: 0 6px;
        border-color: var(--ctp-border);
        background: #0f1726;
        color: #8798b1;
        text-align: center;
        white-space: nowrap;
        font-size: 13px;
    }
    .ctp-methods :deep(.ant-radio-button-wrapper-checked) {
        z-index: 1;
        border-color: #1677ff;
        background: #102340;
        color: #1677ff;
        box-shadow: none;
    }
    .ctp-methods :deep(.ant-radio-button-wrapper:first-child) {
        border-radius: 4px 0 0 4px;
    }
    .ctp-methods :deep(.ant-radio-button-wrapper:last-child) {
        border-radius: 0 4px 4px 0;
    }
    // 下拉挂在面板内，深色背景与普通选中态和hover态分别可辨认。
    :deep(.ctp-dropdown) {
        background: #111c2d;
        border: 1px solid var(--ctp-border);
        color: #dce6f5;
    }
    :deep(.ctp-dropdown .ant-select-item) {
        color: #dce6f5;
        font-size: 13px;
    }
    :deep(.ctp-dropdown .ant-select-item-option-active) {
        background: #14243a;
    }
    :deep(.ctp-dropdown .ant-select-item-option-selected) {
        background: #12345a;
    }
</style>
