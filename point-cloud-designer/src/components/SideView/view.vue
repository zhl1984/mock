<template>
    <div class="side-view">
        <div style="height: 100%" ref="dom" @dblclick="handleDoubleClick"></div>
        <div class="title1">{{ title }}</div>
        <div v-if="expanded" class="pc-side-view-close-tool">
            <span
                class="pc-side-view-close-icon"
                role="button"
                tabindex="0"
                :title="$$('close')"
                :aria-label="$$('close')"
                @click.stop="handleClose"
                @keydown.enter.prevent="handleClose"
                @keydown.space.prevent="handleClose"
                @dblclick.stop
                ><CloseCircleOutlined
            /></span>
        </div>
        <!-- <div class="title2" @click="changeAxis" v-if="axis !== 'z'">{{ title2 }}</div> -->
        <div
            class="info"
            :class="{ 'pc-side-view-info-expanded': expanded }"
            v-show="size.length() > 0"
        >
            <template v-if="props.axis === 'z'">
                <span style="margin-right: 4px">{{ $$('side_length') }}:{{ format(size.x) }}</span>
                <span>{{ $$('side_width') }}:{{ format(size.y) }}</span>
            </template>
            <template v-else-if="props.axis === 'y' || props.axis === '-y'">
                <span style="margin-right: 4px">{{ $$('side_length') }}:{{ format(size.x) }}</span>
                <span>{{ $$('side_height') }}:{{ format(size.z) }}</span>
            </template>
            <template v-else>
                <span style="margin-right: 4px">{{ $$('side_width') }}:{{ format(size.y) }}</span>
                <span>{{ $$('side_height') }}:{{ format(size.z) }}</span>
            </template>
            <!-- {{ `width:${format(state.width)}  length:${format(state.length)}` }} -->
        </div>
    </div>
</template>

<script setup lang="ts">
    import { ref, onMounted, onBeforeMount } from 'vue';
    import { axisType } from 'pc-render';
    import { formatNumber as format } from '../../utils';
    import useSideView from './useSideView';
    import useContextMenu from '../../hook/useContextMenu';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';

    // ***************Props and Emits***************
    interface SideViewProps {
        axis: axisType;
        expanded?: boolean;
    }

    const props = withDefaults(defineProps<SideViewProps>(), {
        axis: 'x',
        expanded: false,
    });
    const emit = defineEmits<{
        (event: 'expand', axis: axisType): void;
        (event: 'close'): void;
    }>();
    // *********************************************

    let editor = useInjectEditor();
    let dom = ref<HTMLDivElement | null>(null);
    let { handleContext, clearContext } = useContextMenu();
    const { title, size, onDBLclick, $$ } = useSideView(dom, props);

    /** 双击小视图放大；放大后双击仍保留原来的归中功能。 */
    function handleDoubleClick() {
        onDBLclick();
        if (!props.expanded) emit('expand', props.axis);
    }

    /** 仅退出放大状态，不改变对象选择或标注。 */
    function handleClose() {
        emit('close');
    }

    onMounted(() => {
        if (dom.value) {
            handleContext(dom.value);
        }
    });

    onBeforeMount(() => {
        clearContext();
    });
</script>

<style lang="less">
    .side-view {
        height: 100%;
        position: relative;
        overflow: hidden;
        color: #dee5eb;

        .info {
            position: absolute;
            top: 10px;
            right: 10px;
            font-size: 12px;

            color: #dee5eb;
            pointer-events: none;
            user-select: none;
        }

        .title1 {
            position: absolute;
            top: 10px;
            font-size: 12px;
            color: #dee5eb;
            left: 10px;
        }

        .pc-side-view-info-expanded {
            right: 44px;
        }

        // 复用照片放大的右上角位置、深灰按钮及圆圈关闭图标尺寸。
        .pc-side-view-close-tool {
            position: absolute;
            right: 6px;
            top: 6px;
            z-index: 1;
        }

        .pc-side-view-close-icon {
            display: inline-block;
            vertical-align: middle;
            width: 28px;
            height: 28px;
            line-height: 28px;
            text-align: center;
            font-size: 20px;
            color: white;
            background: #333333;
            border-radius: 4px;
            cursor: pointer;
        }
    }
</style>
