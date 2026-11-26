<template>
    <div class="main-container">
        <div class="layout-wrap">
            <div class="layout-surface">
                <Layout>
                    <template #main-view><MainView /></template>
                    <template #img-view><ImgView /></template>
                    <template #side-view="{ expandedAxis, expand, close }">
                        <SideView :expanded-axis="expandedAxis" @expand="expand" @close="close" />
                    </template>
                </Layout>
            </div>
        </div>
        <TimeLine
            v-if="state.isSeriesFrame"
            v-show="state.config.showTimeline"
            :config="{ noModelTrack: true }"
        />
    </div>
</template>

<script setup lang="ts">
    import Layout from '../Layout/index.vue';
    import MainView from '../MainView/index.vue';
    import ImgView from '../ImgView/index.vue';
    import SideView from '../SideView/index.vue';
    import TimeLine from '../TimeLine/index.vue';
    import { useInjectEditor } from '../../state';
    const editor = useInjectEditor();
    const { state } = editor;
</script>

<style lang="less">
    .main-container {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        gap: var(--pc-workspace-gap);

        .layout-wrap {
            flex: 1;
            min-height: 0;
            position: relative;
        }

        // 悬窗以外层画布边缘为原点，边框和圆角只裁切内层视图。
        .layout-surface {
            position: absolute;
            inset: 0;
            overflow: hidden;
            border: 1px solid var(--pc-card-border);
            border-radius: var(--pc-card-radius);
            background: var(--pc-card-background);
        }
    }
</style>
