<template>
    <div class="pc-editor">
        <div class="pc-editor-layout">
            <div class="business-container"><Header /></div>
            <div class="content-container-wrap">
                <div class="content-container">
                    <div class="tool-container">
                        <Tool />
                    </div>
                    <Main />
                    <div class="operation-container">
                        <Operation />
                    </div>
                </div>
                <Loading />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import { reactive, onMounted } from 'vue';

    import { useProvideEditor } from '../../state';

    import Header from '../Header/index.vue';
    import Operation from '../Operation/index.vue';
    import Tool from '../Tool/index.vue';
    import Main from './main.vue';

    import Loading from '../Modal/Loading.vue';

    import ModelHelp from '../Modal/sub/ModelHelp.vue';
    import ModalConfirm from '../Modal/sub/ModalConfirm.vue';

    let editor = useProvideEditor();

    onMounted(() => {
        editor.registerModal('ModelHelp', ModelHelp);
        editor.registerModal('ModalConfirm', ModalConfirm);
    });
</script>

<style lang="less">
    .pc-editor {
        width: 100%;
        height: 100%;
        position: relative;
        background: #070b12;

        .pc-editor-layout {
            .business-container {
                position: absolute;
                top: 0px;
                left: 0px;
                right: 0px;
                height: 48px;
                background: #0b1220;
            }

            .content-container-wrap {
                position: absolute;
                top: 48px;
                left: 0px;
                right: 0px;
                bottom: 0px;
                padding: 0;
                background: #070b12;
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
                background: #0b1220;
                border-right: 1px solid #1d2b42;
            }

            .main-container {
                position: absolute;
                top: 0px;
                left: 54px;
                right: 286px;
                bottom: 0px;
            }

            .operation-container {
                position: absolute;
                top: 0px;
                right: 0px;
                width: 286px;
                bottom: 0px;
                padding: 0;
                background: #0b1220;
                border-left: 1px solid #1d2b42;
            }
        }
    }
</style>
