<template>
    <div class="side-view-wrap" :class="{ 'pc-side-view-wrap-expanded': expandedAxis }">
        <View
            v-for="axis in viewAxes"
            v-show="!expandedAxis || expandedAxis === axis"
            :key="axis"
            :axis="axis"
            :expanded="expandedAxis === axis"
            @expand="handleExpand"
            @close="handleClose"
        />
    </div>
</template>

<script setup lang="ts">
    import View from './view.vue';
    import type { axisType } from 'pc-render';

    defineProps<{ expandedAxis: axisType | null }>();
    const emit = defineEmits<{
        (event: 'expand', axis: axisType): void;
        (event: 'close'): void;
    }>();
    const viewAxes: axisType[] = ['z', '-y', '-x'];

    /** 将所选视图交给布局放大，保留三个已挂载的渲染器。 */
    function handleExpand(axis: axisType) {
        emit('expand', axis);
    }

    /** 通知布局恢复原来的三视图宽度。 */
    function handleClose() {
        emit('close');
    }
</script>

<style lang="less">
    .side-view-wrap {
        height: 100%;
        display: flex;
        flex-direction: column;
        padding: 0px 6px;
        background: black;

        .side-view {
            border-bottom: 1px solid #2a2a2a;
            &:last-child {
                border-bottom: none;
            }
        }
    }

    .side-view-wrap.pc-side-view-wrap-expanded {
        padding: 0;

        .side-view {
            border-bottom: none;
        }
    }
</style>
