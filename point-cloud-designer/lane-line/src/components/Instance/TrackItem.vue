<template>
    <div
        :class="track === data.id ? ' instance-track-item active flat ' : 'instance-track-item flat'"
        @click="onTrackClick"
    >
        <div class="track-row" @click.stop="onTrackTool('select')">
            <span class="track-title">
                <i
                    v-if="primaryAnnotateType === '3d'"
                    class="iconfont icon-a-122"
                    style="margin-right: 4px"
                ></i>
                <span class="track-name">{{ data.name }}</span>
                <i
                    class="iconfont icon-tixing invisible"
                    v-show="data.invisible"
                    :title="titleInvisible"
                ></i>
            </span>
            <div class="extra-tool">
                <EditOutlined
                    :title="titleEdit"
                    v-if="data.isTrackItem && canEdit()"
                    @click.stop="onTrackTool('edit')"
                />
                <EyeOutlined
                    class="tool-icon"
                    :title="titleHide"
                    @click.stop="onTrackTool('toggleVisible')"
                    v-if="data.visible"
                />
                <EyeInvisibleOutlined
                    :title="titleShow"
                    class="tool-icon"
                    @click.stop="onTrackTool('toggleVisible')"
                    v-else
                />
                <DeleteOutlined
                    :title="titleDelete"
                    v-if="canEdit()"
                    @click.stop="onTrackTool('delete')"
                />
            </div>
        </div>
        <div v-show="data.attrLabel && editor.state.config.showAttr">
            <div class="props">{{ data.attrLabel }}</div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import {
        EyeOutlined,
        EyeInvisibleOutlined,
        DeleteOutlined,
        EditOutlined,
    } from '@ant-design/icons-vue';
    import { computed } from 'vue';
    import { IItem, IState } from './type';
    import { useInjectEditor } from '../../state';
    import useUI from '../../hook/useUI';

    // ***************Props and Emits***************
    let emit = defineEmits(['item-tool', 'track-tool']);
    let props = defineProps<{
        state: IState;
        data: IItem;
        selectMap: Record<string, true>;
        track: string;
        titleHide: string;
        titleShow: string;
        titleEdit: string;
        titleDelete: string;
        titleAnnotation: string;
        titleInvisible: string;
    }>();
    // *********************************************

    let { canEdit } = useUI();
    let editor = useInjectEditor();

    let primaryAnnotateType = computed(() => {
        const child = props.data.data?.[0];
        return child?.annotateType || props.data.annotateType || '3d';
    });

    function onTrackClick(e: MouseEvent) {
        if (props.data.invisible && props.track !== props.data.id) {
            emit('track-tool', 'select', props.data);
        }
    }

    function onTrackTool(action: string) {
        emit('track-tool', action, props.data);
    }
</script>

<style lang="less">
    .instance-track-item {
        padding: 2px;
        padding-left: 12px;
        background: #111c2d;
        border: 1px solid #1d2f49;
        border-radius: 6px;
        margin-bottom: 4px;

        &.flat {
            padding-left: 8px;
        }

        &.active {
            background: #12345a;
            border-color: #2e8cf0;
        }

        .track-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            min-height: 30px;
            padding: 0 6px 0 12px;
            cursor: pointer;
            color: #dce6f5;
            font-size: 14px;
        }

        .track-name {
            display: inline-block;
            padding: 0px 2px;
        }

        .track-title {
            font-size: 14px;
            color: #dce6f5;
            display: inline-flex;
            align-items: center;
        }

        .extra-tool {
            pointer-events: auto;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            color: rgba(177, 177, 177, 0.85);

            .anticon:hover,
            .tool-icon:hover {
                color: #ed4014;
            }
        }

        .props {
            line-height: 16px;
            padding: 4px 10px;
            background: rgba(38, 57, 84, 0.8);
            margin: 4px 0px;
            color: #bec1ca;
            display: inline-block;
            font-size: 14px;
            border-radius: 4px;
            word-wrap: break-word;
        }
    }
</style>
