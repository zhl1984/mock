<template>
    <div ref="domRef" class="instance-wrap">
        <Header
            :object-n="state.objectN"
            @toggle-attr="onToggleAttr"
            @delete-all="onDeleteAll"
        />
        <div class="instance-filter">
            <a-input
                v-model:value="state.labelFilter"
                allow-clear
                size="small"
                :placeholder="$$('label-filter-placeholder')"
            />
        </div>
        <div class="operation-instance">
            <div class="instance-class-list">
                <a-collapse
                    :openAnimation="animation"
                    v-model:activeKey="state.activeClass"
                    :bordered="false"
                >
                    <template #expandIcon="{ isActive }">
                        <CaretRightOutlined :rotate="isActive ? 90 : 0" />
                    </template>
                    <a-collapse-panel v-for="item in filteredList" :key="item.key">
                        <div class="list">
                            <TrackItem
                                v-for="subItem in item.data"
                                @item-tool="onItemTool"
                                @track-tool="onTrackTool"
                                :data="subItem"
                                :state="state"
                                :select-map="state.selectMap"
                                :track="state.trackId"
                                :title-edit="$$('title-edit')"
                                :title-delete="$$('title-delete')"
                                :title-hide="$$('title-hide')"
                                :title-show="$$('title-show')"
                                :title-annotation="$$('title-annotation')"
                                :title-invisible="$$('title-invisible')"
                            />
                        </div>
                        <template #header>
                            <span
                                @click="onClassTool('clickHeader', item)"
                                :class="
                                    !item.isModel && item.classId == editor.state.currentClass
                                        ? 'class-header active'
                                        : 'class-header'
                                "
                            >
                                <WarningOutlined
                                    style="color: #ffa900"
                                    v-if="!item.classType"
                                />
                                <i
                                    class="iconfont icon-lifangti"
                                    v-else
                                    :style="{ color: item.color }"
                                ></i>
                                <span class="class-title limit" :title="item.className">{{
                                    item.className
                                }}</span
                                >{{ `(${item.data.length})` }}
                            </span>
                        </template>
                        <template #extra>
                            <div class="extra-tool" v-show="item.data.length > 0">
                                <EditOutlined
                                    :title="$$('title-edit')"
                                    v-show="item.isModel"
                                    @click.stop="onClassTool('edit', item)"
                                />
                                <EyeOutlined
                                    :title="$$('title-hide')"
                                    @click.stop="onClassTool('toggleVisible', item)"
                                    v-if="item.visible"
                                />
                                <EyeInvisibleOutlined
                                    :title="$$('title-show')"
                                    @click.stop="onClassTool('toggleVisible', item)"
                                    v-else
                                />
                                <DeleteOutlined
                                    :title="$$('title-delete')"
                                    @click.stop="onClassTool('delete', item)"
                                    v-if="canEdit()"
                                />
                            </div>
                        </template>
                    </a-collapse-panel>
                </a-collapse>
            </div>
            <div v-show="!canOperate() || isPlay()" class="over-not-allowed"></div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import {
        EyeOutlined,
        DeleteOutlined,
        CaretRightOutlined,
        WarningOutlined,
        EyeInvisibleOutlined,
        EditOutlined,
    } from '@ant-design/icons-vue';
    import useUI from '../../hook/useUI';
    import useInstance, { animation } from './useInstance';
    import Header from './Header.vue';
    import TrackItem from './TrackItem.vue';

    let { canEdit, canOperate, isPlay } = useUI();
    let {
        editor,
        state,
        filteredList,
        domRef,
        onTrackTool,
        onItemTool,
        onClassTool,
        onToggleAttr,
        onDeleteAll,
        $$,
    } = useInstance();
</script>

<style lang="less">
    .instance-wrap {
        flex: 1;
        min-height: 0;
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        gap: 0;

        .instance-filter {
            flex-shrink: 0;
            padding: 6px 8px;
            background: #0f1726;
            border-bottom: 1px solid #1e304a;

            .ant-input,
            .ant-input-affix-wrapper {
                background: #111c2d;
                border-color: #1e304a;
                color: #dce6f5;
            }
        }

        .operation-instance {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
        }
    }
    .operation-instance {
        background: #0f1726;
        text-align: left;
        position: relative;
        min-height: 0;

        .ant-collapse-extra {
            pointer-events: none;
        }
        .class-header {
            position: absolute;
            inset: 0;
            padding-left: 36px;
            line-height: 30px;
            &.active {
                background: #16385f;
                color: #ffffff;
            }
        }
        .instance-class-list {
            max-height: none;
        }

        .class-title {
            display: inline-block;
            max-width: 140px;
            line-height: 1;
            vertical-align: middle;
            margin-left: 8px;
        }

        .iconfont {
            font-size: 14px;
        }

        .list {
            padding: 4px 4px 6px;

            .invisible {
                font-size: 12px;
                color: #d19114;
                margin-left: 4px;
            }
            .item {
                padding-left: 36px;
                padding-right: 4px;
                cursor: pointer;
                height: 30px;
                line-height: 30px;
                color: #b7c4d7;
                font-size: 12px;

                .tool-icon {
                    font-size: 14px;
                    float: right;
                    margin-left: 6px;
                    margin-top: 10px;
                    color: rgba(177, 177, 177, 0.85);
                    line-height: 1;
                }
                &:hover .tool-icon {
                    display: block;
                    color: white;
                    &:hover {
                        color: #ed4014;
                    }
                }
            }

            .item:hover {
                background: #14243a;
            }
            .item.active {
                background: #0f62b7;
                color: #ffffff;
            }
        }
        .extra-tool {
            pointer-events: auto;
            height: 100%;
            float: right;
            padding-right: 8px;
            .anticon,
            .iconfont {
                margin-left: 6px;
                &:hover {
                    color: #ed4014;
                }
            }
        }

        .ant-collapse > .ant-collapse-item {
            margin-bottom: 0px;
        }

        .ant-collapse > .ant-collapse-item > .ant-collapse-header {
            background: #111c2d;
            height: 30px;
            .ant-collapse-arrow {
                z-index: 2;
            }
        }
        .ant-collapse > .ant-collapse-item {
            background: #0f1726;
            border-color: #1e304a !important;
        }

        .ant-collapse .ant-collapse-extra {
            position: absolute !important;
            top: 0px !important;
            left: 40px !important;
            right: 0px !important;
            bottom: 0px !important;
            line-height: 30px !important;
        }
    }
</style>
