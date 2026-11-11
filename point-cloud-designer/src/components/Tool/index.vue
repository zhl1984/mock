<template>
    <Setting :config="{ noAnnotate: true }">
        <template #tool>
            <div
                ref="toolbar"
                class="pc-editor-editor"
                v-show="!editor.state.config.showSingleImgView"
            >
                <template v-for="item in tools" :key="item.action">
                    <ToolIconButton
                        v-if="item.action === 'create3DStandardBox'"
                        v-show="item.isDisplay(editor)"
                        data-tool="create3DStandardBox"
                        :active="item.isActive(editor) || panelOpen"
                        :disabled="blocked"
                        :icon="item.getIcon(editor)"
                        :title="item.title($$)"
                        @click="handleCuboidTool"
                    />
                    <ToolPopover v-else-if="item.menu && item.isDisplay(editor)">
                        <ToolIconButton
                            :active="item.isActive(editor)"
                            :button-style="item.getStyle ? item.getStyle(editor) : ''"
                            :disabled="!!(item.isDisabled && item.isDisabled(editor))"
                            :hasMsg="!!(item.hasMsg && item.hasMsg(editor))"
                            :icon="item.getIcon(editor)"
                            :title="item.title($$)"
                        />
                        <template #content>
                            <component :is="item.menu()" />
                        </template>
                    </ToolPopover>
                    <ToolIconButton
                        v-else
                        v-show="item.isDisplay(editor)"
                        :data-tool="item.action"
                        :active="item.isActive(editor)"
                        :button-style="item.getStyle ? item.getStyle(editor) : ''"
                        :disabled="!!(item.isDisabled && item.isDisabled(editor))"
                        :hasMsg="!!(item.hasMsg && item.hasMsg(editor))"
                        :icon="item.getIcon(editor)"
                        :title="item.title($$)"
                        @click="handleToolAction(item.action)"
                    />
                    <div v-if="item.extra && item.isDisplay(editor)">
                        <component :is="item.extra()" />
                    </div>
                </template>
                <AiPreannotation :drawing-panel-open="panelOpen" @open="closePanel" />
                <div
                    v-show="editor.state.status === StatusType.Play"
                    class="over-not-allowed"
                ></div>
            </div>
            <CuboidToolPanel
                v-if="panelOpen"
                :anchor="anchor"
                :label="editor.state.currentClass"
                :method="method"
                :blocked="blocked"
                @close="closePanel"
                @label-change="handleLabelChange"
                @method-change="handleMethodChange"
            />
        </template>
    </Setting>
</template>

<script setup lang="ts">
    import Setting from './base.vue';
    import ToolIconButton from './ToolIconButton.vue';
    import ToolPopover from './ToolPopover.vue';
    import useTool from './useTool';
    import CuboidToolPanel from './CuboidToolPanel.vue';
    import AiPreannotation from './AiPreannotation.vue';
    import { useCuboidToolPanel } from './useCuboidToolPanel';
    import { useInjectEditor } from '../../state';
    import { StatusType } from 'pc-editor';
    import * as locale from './lang';

    let editor = useInjectEditor();
    let $$ = editor.bindLocale(locale);

    let { tools, onTool } = useTool();
    const {
        toolbar,
        anchor,
        panelOpen,
        method,
        blocked,
        handleCuboidTool,
        handleLabelChange,
        handleMethodChange,
        handleToolAction,
        closePanel,
    } = useCuboidToolPanel(onTool);
</script>

<style lang="less">
    .pc-editor-editor {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding-top: 8px;

        > .item {
            box-sizing: border-box;
            flex: 0 0 36px;
            width: 36px;
            height: 36px;
        }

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
            margin-bottom: 0;
            position: relative;
            .title {
                display: none;
            }

            .msg {
                position: absolute;
                right: 2px;
                top: 2px;
                color: white;
                background: red;
                border-radius: 30px;
                font-size: 16px;
                display: inline-block;
                width: 14px;
                height: 14px;
                line-height: 14px;
                text-align: center;
            }

            .iconfont {
                font-size: 21px;
            }

            &:disabled,
            &.disabled {
                color: #4f5d72;
                cursor: not-allowed;
                opacity: 0.45;
            }

            &:hover {
                background: #101c2d;
                border-color: #1e3b5d;
                color: #eef4ff;
            }
            &.disabled:hover {
                background: transparent;
                border-color: transparent;
                color: #4f5d72;
            }
            &.active {
                background: #2f72f6;
                border-color: #2f72f6;
                color: #ffffff;
            }
        }
    }

    .editor-bottom {
        position: absolute;
        bottom: 0px;
        left: 0px;
        right: 0px;
        height: 120px;
        flex-direction: column-reverse;
    }

    .editor-info-tooltip {
        max-width: 250px;
        max-height: 80vh;
        overflow-x: hidden;
        overflow-y: auto;
        width: 250px;
        min-height: 100px;
        background: #333333;
        border-radius: 4px;
        padding: 4px;
        color: #bec1ca;
        font-size: 12px;

        .ant-slider-handle {
            background-color: #ffffff;
            border: solid 2px #2e8cf0;
        }

        .ant-slider-track {
            background-color: #2e8cf0;
        }

        .ant-tooltip-inner {
            color: #bec1ca;
        }

        .ant-checkbox-wrapper {
            margin-left: 0px !important;
            margin-right: 10px !important;
            margin-bottom: 10px !important;
        }

        .divider {
            border-top: 1px solid #6c6c6c;
            display: inline-block;
            width: 240px;
            vertical-align: middle;
        }

        .ant-tooltip-arrow {
            display: none;
        }
        .ant-tooltip-content {
            position: relative;
            .close {
                position: absolute;
                right: 6px;
                top: 6px;
                font-size: 20px;
                cursor: pointer;
            }
        }

        .ant-tooltip-inner {
            box-shadow: none;
        }

        .wrap {
            padding-left: 14px;
            // .ant-row {
            //     font-size: 12px;
            //     line-height: 21px;
            // }
        }

        .title1 {
            // font-weight: bold;
            font-size: 16px;
            line-height: 36px;
            color: white;
            text-align: center;
        }

        .title2 {
            // font-weight: 600;
            font-size: 12px;
            line-height: 30px;
            color: white;
        }

        .title3 {
            font-size: 12px;
            line-height: 26px;
        }

        .ant-checkbox-wrapper {
            font-size: 12px;
            color: #bec1ca;
        }
    }
    .tool-btn-tooltip {
        .tool-btn {
            display: flex;
            margin: 4px;
            border-radius: 2px;
            justify-content: center;
            align-items: center;
            width: 30px;
            height: 30px;
            background: transparent;
            color: #a7b5c9;

            &:hover {
                background: #101c2d;
                color: #dee5eb;
            }

            &.active {
                background: #12375f;
                color: #dee5eb;
            }
        }
    }
</style>
