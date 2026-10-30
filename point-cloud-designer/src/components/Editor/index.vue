<template>
    <div class="pc-editor" :style="operationStyle">
        <div class="pc-editor-layout">
            <div class="business-container"><Header /></div>
            <div class="content-container-wrap">
                <div class="content-container">
                    <div class="tool-container">
                        <Tool />
                    </div>
                    <Main />
                    <div class="operation-container">
                        <Operation @panel-toggle="setPanelOpen" />
                    </div>
                </div>
                <Loading />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import { computed, ref, onMounted } from 'vue';

    import { useProvideEditor } from '../../state';

    import Header from '../Header/index.vue';
    import Operation from '../Operation/index.vue';
    import Tool from '../Tool/index.vue';
    import Main from './main.vue';

    import Loading from '../Modal/Loading.vue';

    import ModelHelp from '../Modal/sub/ModelHelp.vue';
    import ModalConfirm from '../Modal/sub/ModalConfirm.vue';

    let editor = useProvideEditor();
    const panelOpen = ref(true);
    const operationStyle = computed(() => ({
        '--pc-operation-width': panelOpen.value ? '358px' : '48px',
    }));

    /** 关闭内容时保留页签，并让中央画布响应右侧宽度变化。 */
    function setPanelOpen(open: boolean) {
        panelOpen.value = open;
    }

    onMounted(() => {
        editor.registerModal('ModelHelp', ModelHelp);
        editor.registerModal('ModalConfirm', ModalConfirm);
    });
</script>

<style lang="less">
    .pc-editor {
        --pc-workspace-gap: 10px;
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
                width: 54px;
                min-width: 54px;
                max-width: 54px;
                bottom: 0px;
                flex: 0 0 54px;
                transform: none;
                background: var(--pc-card-background);
                border: 1px solid var(--pc-card-border);
                border-radius: var(--pc-card-radius);
            }

            .main-container {
                position: absolute;
                top: 0px;
                left: calc(54px + var(--pc-workspace-gap));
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
                overflow: hidden;
                background: var(--pc-card-background);
                border: 1px solid var(--pc-card-border);
                border-radius: var(--pc-card-radius);
            }
        }
    }
</style>
