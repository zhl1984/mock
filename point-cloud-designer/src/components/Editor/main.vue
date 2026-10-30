<template>
    <div class="main-container">
        <div class="layout-wrap">
            <Layout>
                <template #main-view>
                    <MainView>
                        <template #editClass><EditClass /></template>
                    </MainView>
                </template>
                <template #img-view><ImgView /></template>
                <template #side-view="{ expandedAxis, expand, close }">
                    <SideView :expanded-axis="expandedAxis" @expand="expand" @close="close" />
                </template>
            </Layout>
        </div>
        <div class="frame-wrap" v-if="state.isSeriesFrame" v-show="state.config.showTimeline">
            <TimeLine :config="{ noModelTrack: true }" />
        </div>
    </div>
</template>

<script setup lang="ts">
    import Layout from '../Layout/index.vue';
    import MainView from '../MainView/index.vue';
    import ImgView from '../ImgView/index.vue';
    import SideView from '../SideView/index.vue';
    import EditClass from '../EditClass/bs/main.vue';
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
            overflow: hidden;
            border: 1px solid var(--pc-card-border);
            border-radius: var(--pc-card-radius);
            background: var(--pc-card-background);
        }

        .frame-wrap {
            flex: 0 0 auto;
            height: 106px;
            box-sizing: border-box;
            min-width: 0;
            overflow: hidden;
            border: 1px solid var(--pc-card-border);
            border-radius: var(--pc-card-radius);
            background: var(--pc-card-background);
        }
    }
</style>
