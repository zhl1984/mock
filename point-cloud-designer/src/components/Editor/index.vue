<template>
    <div class="pc-editor" :style="operationStyle">
        <div class="pc-editor-layout">
            <div class="business-container"><Header /></div>
            <div class="content-container-wrap">
                <div ref="workspace" class="content-container">
                    <div class="tool-container">
                        <Tool />
                    </div>
                    <Main ref="main" />
                    <div class="operation-container">
                        <Operation
                            :canvas-element="canvasElement"
                            @panel-toggle="setPanelOpen"
                            @resize-start="startResize"
                        />
                    </div>
                </div>
                <Loading />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue';
    import { useWorkbenchLayout } from '../../../../src/views/image-annotation-workbench/useWorkbenchLayout';
    import { bindPointSizeShortcuts } from '../../common/pointSizeShortcuts';
    import { bindImageHoverGuideShortcuts } from '../../common/imageHoverGuideShortcuts';
    import { bindOnlySelectedShortcuts } from '../../common/onlySelectedShortcuts';
    import { bindToolShortcuts } from '../../common/toolShortcuts';
    import { applyStackFrames } from '../../common/stackFrames';

    import { useProvideEditor } from '../../state';

    import Header from '../Header/index.vue';
    import Operation from '../Operation/index.vue';
    import Tool from '../Tool/index.vue';
    import Main from './main.vue';

    import Loading from '../Modal/Loading.vue';

    import ModelHelp from '../Modal/sub/ModelHelp.vue';
    import ModalConfirm from '../Modal/sub/ModalConfirm.vue';

    let editor = useProvideEditor();
    let clearPointSizeShortcuts: (() => void) | undefined;
    let clearImageHoverGuideShortcuts: (() => void) | undefined;
    // UI和快捷键同步同一渲染开关，关闭时立即调度清理当前指示线。
    watch(
        () => editor.state.config.showImageHoverGuide,
        (visible) => {
            editor.pc.showImageHoverGuide = visible;
            editor.pc.render();
        },
        { immediate: true, flush: 'sync' },
    );
    let clearOnlySelectedShortcuts: (() => void) | undefined;
    let clearToolShortcuts: (() => void) | undefined;
    watch(
        () => editor.state.config.onlySelected,
        (enabled) => {
            editor.pc.onlySelected = enabled;
            editor.pc.setHoveredObject();
            if (editor.state.config.stackMode) void applyStackFrames(editor);
            editor.pc.render();
        },
        { immediate: true, flush: 'sync' },
    );
    const workspace = ref<HTMLElement>();
    const main = ref<InstanceType<typeof Main>>();
    const canvasElement = computed(
        () => main.value?.$el?.querySelector('.layout-wrap') as HTMLElement | undefined,
    );
    const panelOpen = ref(true);
    const { style: layoutStyle, startResize } = useWorkbenchLayout(
        () => workspace.value,
        () => canvasElement.value,
        () => panelOpen.value,
    );
    const operationStyle = computed(() => ({
        ...layoutStyle.value,
        '--pc-operation-width': panelOpen.value ? 'var(--iaw-result-panel-width)' : '48px',
    }));

    /** 关闭内容时保留页签，并让中央画布响应右侧宽度变化。 */
    function setPanelOpen(open: boolean) {
        panelOpen.value = open;
    }

    onMounted(() => {
        clearToolShortcuts = bindToolShortcuts(editor);
        clearPointSizeShortcuts = bindPointSizeShortcuts(editor);
        clearImageHoverGuideShortcuts = bindImageHoverGuideShortcuts(editor);
        clearOnlySelectedShortcuts = bindOnlySelectedShortcuts(editor);
        editor.registerModal('ModelHelp', ModelHelp);
        editor.registerModal('ModalConfirm', ModalConfirm);
    });
    // 路由卸载时释放快捷键，避免再次进入后重复调整。
    onBeforeUnmount(() => {
        clearToolShortcuts?.();
        clearPointSizeShortcuts?.();
        clearImageHoverGuideShortcuts?.();
        clearOnlySelectedShortcuts?.();
    });
</script>

<style lang="less">
    .pc-editor {
        --pc-workspace-gap: 12px;
        --pc-card-radius: 8px;
        --pc-card-border: #20314a;
        --pc-card-background: #0b1220;
        width: 100%;
        height: 100%;
        position: relative;
        background: #070b12;

        .pc-editor-layout {
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            width: 100%;
            height: 100%;
            min-height: 0;
            gap: var(--pc-workspace-gap);
            padding: var(--pc-workspace-gap);

            .business-container {
                flex: 0 0 48px;
                height: 48px;
                min-width: 0;
                border: 1px solid var(--pc-card-border);
                border-radius: var(--pc-card-radius);
                background: var(--pc-card-background);

                > .pc-flow {
                    border-bottom: none;
                    border-radius: inherit;
                    background: transparent;
                }
            }

            .content-container-wrap {
                position: relative;
                flex: 1;
                min-height: 0;
                min-width: 0;
            }

            .content-container {
                height: 100%;
                position: relative;
            }

            .tool-container {
                position: absolute;
                top: 0px;
                left: 0px;
                width: 48px;
                min-width: 48px;
                max-width: 48px;
                bottom: 0px;
                flex: 0 0 48px;
                transform: none;
                background: var(--pc-card-background);
                border: 1px solid var(--pc-card-border);
                border-radius: var(--pc-card-radius);
            }

            .main-container {
                position: absolute;
                top: 0px;
                left: calc(48px + var(--pc-workspace-gap));
                right: calc(var(--pc-operation-width) + var(--pc-workspace-gap));
                bottom: 0px;
            }

            .operation-container {
                position: absolute;
                top: 0px;
                right: 0px;
                width: var(--pc-operation-width);
                bottom: 0px;
                padding: 0;
                overflow: visible;
                background: transparent;
                border: 0;
            }
        }
    }
</style>
