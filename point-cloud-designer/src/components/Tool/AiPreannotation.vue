<template>
    <button
        v-if="visible"
        ref="trigger"
        type="button"
        class="pc-ai-trigger"
        :class="{ 'pc-ai-trigger-active': open }"
        :disabled="disabled"
        :title="$$('ai_title')"
        :aria-label="$$('ai_title')"
        :aria-expanded="open"
        aria-haspopup="dialog"
        @click="toggleOpen"
    >
        <span aria-hidden="true">AI</span>
    </button>
    <Teleport v-if="open" to=".content-container">
        <section
            ref="panel"
            class="pc-ai-panel"
            :style="panelStyle"
            role="dialog"
            :aria-label="$$('ai_title')"
            @pointerdown.stop
            @wheel.stop
            @keydown.stop
        >
            <div class="pc-ai-content">
                <h3>{{ $$('ai_title') }}</h3>
                <label for="pc-ai-model">{{ $$('ai_model') }}</label>
                <a-select
                    id="pc-ai-model"
                    v-model:value="modelId"
                    :options="options"
                    :loading="loading"
                    :disabled="running || loading"
                    :getPopupContainer="popupContainer"
                    :placeholder="$$('ai_model_placeholder')"
                    :aria-label="$$('ai_model')"
                />
                <div class="pc-ai-slider">
                    <label id="pc-ai-confidence-label">{{ $$('ai_confidence') }}</label>
                    <a-slider
                        v-model:value="confidence"
                        :min="0"
                        :max="1"
                        :step="0.01"
                        :disabled="running"
                        aria-labelledby="pc-ai-confidence-label"
                    />
                    <output>{{ confidenceText }}</output>
                </div>
                <footer>
                    <a-button :disabled="running || loading" @click="reset">{{
                        $$('ai_reset')
                    }}</a-button>
                    <a-button
                        type="primary"
                        :loading="running"
                        :disabled="cannotRun"
                        @click="run"
                        >{{ $$('ai_run') }}</a-button
                    >
                </footer>
            </div>
        </section>
    </Teleport>
</template>

<script setup lang="ts">
    import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
    import { OPType } from 'pc-editor';
    import { useInjectEditor } from '../../state';
    import { appendPreannotations, canPreannotate } from '../../common/preannotation';
    import {
        getPointCloudAiModels,
        runPointCloudAi,
        type PointCloudAiModel,
    } from '../../../../src/api/point-cloud-ai';
    import * as locale from './lang';

    const props = defineProps<{ drawingPanelOpen: boolean }>();
    const emit = defineEmits<{ (event: 'open'): void }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const trigger = ref<HTMLButtonElement>();
    const panel = ref<HTMLElement>();
    const open = ref(false);
    const models = ref<PointCloudAiModel[]>([]);
    const modelId = ref<string>();
    const confidence = ref(0.5);
    const confidenceText = computed(() => confidence.value.toFixed(2));
    const options = computed(() =>
        models.value.map((model) => ({ label: model.name, value: model.id })),
    );
    const loading = ref(false);
    const running = ref(false);
    const visible = computed(() => editor.state.modeConfig.op === OPType.EXECUTE);
    const disabled = computed(() => running.value || !canPreannotate(editor, true));
    const cannotRun = computed(
        () => running.value || loading.value || !modelId.value || !canPreannotate(editor),
    );
    const panelStyle = ref<Record<string, string>>({});
    let modelEpoch = 0;
    let runEpoch = 0;
    let disposed = false;
    let observer: ResizeObserver | undefined;

    /** 面板沿用工具浮层的画布边界和箭头锚点，缩放及矮屏时内部滚动。 */
    function updatePosition(): void {
        const area = panel.value?.parentElement;
        const button = trigger.value;
        if (!area || !panel.value || !button) return;
        const bounds = area.getBoundingClientRect();
        const anchor = button.getBoundingClientRect();
        const toolbar = button.closest('.tool-container')?.getBoundingClientRect();
        const left = (toolbar?.right ?? anchor.right) - bounds.left + 10;
        const height = Math.min(panel.value.offsetHeight, bounds.height);
        const center = anchor.top + anchor.height / 2 - bounds.top;
        const top = Math.max(0, Math.min(center - height / 2, bounds.height - height));
        panelStyle.value = {
            left: `${left}px`,
            top: `${top}px`,
            maxWidth: `${Math.max(0, bounds.width - left)}px`,
            '--pc-ai-height': `${Math.max(0, bounds.height - top - 2)}px`,
            '--pc-ai-arrow': `${Math.max(12, Math.min(height - 12, center - top))}px`,
        };
    }

    /** 关闭保留模型及阈值，配置加载的迟到响应不能重新打开或污染新帧。 */
    function close(): void {
        open.value = false;
        modelEpoch++;
        loading.value = false;
        observer?.disconnect();
    }

    /** 打开配置先退出绘制，刷新可用模型，与立体框配置互斥。 */
    async function toggleOpen(): Promise<void> {
        if (disabled.value) return;
        if (open.value) return close();
        emit('open');
        editor.actionManager.stopCurrentAction();
        open.value = true;
        const version = ++modelEpoch;
        loading.value = true;
        await nextTick();
        updatePosition();
        observer?.disconnect();
        observer = new ResizeObserver(updatePosition);
        if (panel.value) observer.observe(panel.value);
        if (panel.value?.parentElement) observer.observe(panel.value.parentElement);
        try {
            const available = await getPointCloudAiModels();
            if (disposed || version !== modelEpoch) return;
            models.value = available;
            if (!available.some((model) => model.id === modelId.value))
                modelId.value = available[0]?.id;
        } catch {
            if (disposed || version !== modelEpoch) return;
            models.value = [];
            modelId.value = undefined;
            editor.showMsg('error', $$('ai_models_failed'));
        } finally {
            if (version === modelEpoch) loading.value = false;
        }
    }

    /** 重置只影响下一次推理配置，不清除已有对象。 */
    function reset(): void {
        modelId.value = models.value[0]?.id;
        confidence.value = 0.5;
    }

    /** 捕获帧上下文，过期推理不落入其他帧；当前帧结果整组可撤销。 */
    async function run(): Promise<void> {
        if (cannotRun.value || !modelId.value) return;
        const version = ++runEpoch;
        const frame = editor.getCurrentFrame();
        const request = { modelId: modelId.value, confidence: confidence.value };
        running.value = true;
        try {
            const detections = await runPointCloudAi(request);
            if (
                disposed ||
                version !== runEpoch ||
                editor.getCurrentFrame() !== frame ||
                !canPreannotate(editor)
            )
                return;
            const count = appendPreannotations(editor, detections, request.modelId);
            editor.showMsg(
                count ? 'success' : 'info',
                count ? $$('ai_success', { count }) : $$('ai_empty'),
            );
        } catch {
            if (!disposed && version === runEpoch) editor.showMsg('error', $$('ai_run_failed'));
        } finally {
            if (version === runEpoch) running.value = false;
        }
    }

    /** 下拉留在浮层内部，点击选项不触发外部关闭。 */
    function popupContainer(): HTMLElement {
        return panel.value || document.body;
    }
    /** 点击外部和其他工具只收起配置。 */
    function handleOutside(event: PointerEvent): void {
        const target = event.target;
        if (
            target instanceof Node &&
            !panel.value?.contains(target) &&
            !trigger.value?.contains(target)
        )
            close();
    }
    /** Esc优先关闭；面板内按键交由控件处理，再由面板阻断向画布冒泡。 */
    function handleKeydown(event: KeyboardEvent): void {
        if (!open.value) return;
        if (event.key === 'Escape' && !event.isComposing) {
            event.stopImmediatePropagation();
            event.preventDefault();
            close();
        } else if (!(event.target instanceof Node) || !panel.value?.contains(event.target)) {
            // 面板打开但焦点仍在画布时，不能触发背后的绘制、删除和切帧。
            event.stopImmediatePropagation();
        }
    }
    /** 切换帧、样本或模式即使稍后返回原帧，也不接受旧请求。 */
    function invalidate(): void {
        runEpoch++;
        running.value = false;
        close();
    }
    watch(
        () => [
            editor.state.frameIndex,
            editor.state.frames,
            editor.bsState.datasetId,
            editor.state.modeConfig.op,
        ],
        invalidate,
        { flush: 'sync' },
    );
    watch(() => editor.state.config.showSingleImgView, close);
    watch(
        () => props.drawingPanelOpen,
        (value) => {
            if (value) close();
        },
    );
    watch(
        () => canPreannotate(editor, true),
        (value) => {
            if (!value) invalidate();
        },
    );
    onMounted(() => {
        document.addEventListener('pointerdown', handleOutside);
        window.addEventListener('keydown', handleKeydown, true);
        window.addEventListener('resize', updatePosition);
        document.addEventListener('scroll', updatePosition, true);
    });
    // 卸载时取消所有迟到响应及DOM监听。
    onBeforeUnmount(() => {
        disposed = true;
        invalidate();
        document.removeEventListener('pointerdown', handleOutside);
        window.removeEventListener('keydown', handleKeydown, true);
        window.removeEventListener('resize', updatePosition);
        document.removeEventListener('scroll', updatePosition, true);
    });
</script>

<style scoped lang="less">
    .pc-ai-trigger {
        display: grid;
        place-items: center;
        flex: 0 0 36px;
        width: 36px;
        height: 36px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: #a7b5c9;
        cursor: pointer;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
    }
    .pc-ai-trigger:hover:not(:disabled) {
        border-color: #1e3b5d;
        background: #101c2d;
        color: #eef4ff;
    }
    .pc-ai-trigger-active {
        border-color: #2f72f6;
        background: #2f72f6;
        color: #fff;
    }
    .pc-ai-trigger:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .pc-ai-panel {
        position: absolute;
        z-index: 30;
        box-sizing: border-box;
        width: 276px;
        border: 1px solid #2a405d;
        border-radius: 8px;
        background: #0f1726;
        color: #dce6f5;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        font-size: 14px;
        line-height: 20px;
        text-align: left;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
    }
    .pc-ai-panel::before,
    .pc-ai-panel::after {
        position: absolute;
        top: var(--pc-ai-arrow, 32px);
        left: -10px;
        content: '';
        width: 0;
        height: 0;
        transform: translateY(-50%);
        border-top: 10px solid transparent;
        border-bottom: 10px solid transparent;
        border-right: 10px solid #2a405d;
        pointer-events: none;
    }
    .pc-ai-panel::after {
        left: -9px;
        border-top-width: 9px;
        border-bottom-width: 9px;
        border-right-color: #0f1726;
    }
    .pc-ai-content {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 12px;
        box-sizing: border-box;
        max-height: var(--pc-ai-height);
        overflow-y: auto;
        border-radius: inherit;
    }
    h3 {
        margin: -12px -12px 0;
        padding: 12px;
        border-bottom: 1px solid var(--iaw-card-border, #20314a);
        color: inherit;
        font-size: 16px;
        font-weight: 700;
        line-height: 22px;
    }
    .pc-ai-slider {
        display: grid;
        grid-template-columns: 84px minmax(0, 1fr) 38px;
        column-gap: 8px;
        align-items: center;
        min-height: 34px;
        font-size: 13px;
    }
    .pc-ai-slider label {
        font-size: 14px;
        font-weight: 400;
    }
    output {
        text-align: right;
    }
    .pc-ai-slider :deep(.ant-slider) {
        margin: 10px 5px;
        min-width: 0;
    }
    :deep(.ant-slider-rail) {
        background: #4f5d72 !important;
    }
    :deep(.ant-slider-track) {
        background: #1677ff !important;
    }
    :deep(.ant-slider-handle) {
        background: #fff;
        border-color: #1677ff;
    }
    :deep(.ant-select) {
        width: 100%;
        font-size: 13px;
    }
    :deep(.ant-select-selector) {
        background: #111c2d !important;
        border-color: #2a405d !important;
        color: #dce6f5;
        border-radius: 4px;
    }
    :deep(.ant-select-arrow),
    :deep(.ant-select-selection-placeholder) {
        color: #8798b1;
    }
    :deep(.ant-select-dropdown) {
        background: #111c2d;
        border: 1px solid #2a405d;
    }
    :deep(.ant-select-item) {
        color: #dce6f5;
        font-size: 13px;
    }
    :deep(.ant-select-item-option-active) {
        background: #14243a;
    }
    :deep(.ant-select-item-option-selected) {
        background: #12345a;
    }
    footer {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }
    footer :deep(.ant-btn) {
        height: 30px;
        font-size: 13px;
        border-radius: 4px;
        border-color: #2a405d;
        background: #111c2d;
        color: #dce6f5;
        box-shadow: none;
    }
    footer :deep(.ant-btn-primary) {
        background: #1677ff;
        border-color: #1677ff;
        color: white;
    }
    footer :deep(.ant-btn:hover:not(:disabled)) {
        border-color: #4096ff;
        color: #4096ff;
    }
    footer :deep(.ant-btn-primary:hover:not(:disabled)) {
        background: #4096ff;
        color: white;
    }
    footer :deep(.ant-btn:disabled) {
        background: #111c2d;
        border-color: #2a405d;
        color: #4f5d72;
    }
</style>
