<template>
    <div class="layout-main-container">
        <div
            v-show="!state.config.showSingleImgView && editor.state.imgViews.length > 0"
            :style="{
                width: `${imgViewWidth}px`,
            }"
            class="img-view-container"
        >
            <div v-show="state.config.showImgView" style="width: 100%; height: 100%">
                <slot name="img-view"></slot>
            </div>
            <div ref="handleImg" class="handle-line-img"></div>
            <div @click="toggleImgView" class="visible-handle img">
                <LeftOutlined v-if="state.config.showImgView" />
                <RightOutlined v-else />
            </div>
        </div>
        <div
            class="main-view-container"
            :style="{ left: `${imgViewWidth}px` }"
        >
            <div style="position: relative; width: 100%; height: 100%">
                <slot name="main-view"></slot>
            </div>
        </div>
        <Modal />
    </div>
</template>

<script setup lang="ts">
    // import { PointCloud } from '../lib';
    import { reactive, computed, ref, watch, onMounted, nextTick } from 'vue';
    import { useInjectState } from '../../state';
    import { useInjectEditor } from '../../state';
    import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue';
    import * as _ from 'lodash';
    import Modal from '../Modal/index.vue';

    let state = useInjectState();
    let editor = useInjectEditor();
    let info = reactive({
        imgViewWidth: 230,
    });
    function toggleImgView() {
        state.config.showImgView = !state.config.showImgView;
        if (info.imgViewWidth < 100) {
            info.imgViewWidth = 230;
        }
    }

    onMounted(() => {
        initResize();
    });

    watch(
        () => [
            state.config.showImgView,
            state.config.showOperationView,
            state.config.showSingleImgView,
            state.config.showTimeline,
        ],
        () => {
            nextTick(() => {
                render();
            });
        },
    );
    const handleImg = ref<HTMLElement | null>(null);
    // 加载相机前以及放大相机时，主画布占用全部可用宽度。
    const imgViewWidth = computed(() =>
        state.config.showImgView && !state.config.showSingleImgView && state.imgViews.length
            ? info.imgViewWidth
            : 0,
    );

    const render = _.throttle(() => {
        editor.pc.render();
    }, 30);
    function addEventListenerResize(dom: HTMLElement, side: 1 | -1, callBack: Function) {
        let start = 0;
        let offsetX = 0;
        let width = 0;
        let onMouseDown = (event: MouseEvent) => {
            let parent = dom.parentElement;
            width = parent?.clientWidth || 0;
            document.body.style.cursor = 'ew-resize';
            dom.classList.add('active');
            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
            start = event.screenX;
        };
        let onMouseMove = (event: MouseEvent) => {
            offsetX = start - event.screenX;
            start = event.screenX;
            width += side * offsetX;
            callBack && callBack({ offsetX, width });
        };
        let onMouseUp = () => {
            document.body.style.cursor = '';
            dom.classList.remove('active');
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
        dom.addEventListener('mousedown', onMouseDown);
        return () => {
            dom.removeEventListener('mousedown', onMouseDown);
        };
    }
    function initResize() {
        if (handleImg.value) {
            addEventListenerResize(handleImg.value, -1, (data: any) => {
                let width = data.width;
                info.imgViewWidth = width > 500 ? 500 : width < 100 ? 0 : width;
                state.config.showImgView = info.imgViewWidth > 100;
                render();
            });
        }
    }
</script>

<style lang="less">
    .layout-main-container {
        width: 100%;
        height: 100%;
        position: relative;
        user-select: none;
        padding: 6px 0px;

        .img-view-container {
            position: absolute;
            top: 0px;
            left: 0px;
            width: 230px;
            bottom: 0px;
            z-index: 1;
            // padding-right: 3px;
            border-right: 3px solid transparent;
        }

        .main-view-container {
            position: absolute;
            top: 0px;
            right: 0;
            bottom: 0px;
            background-color: black;
        }

        .handle-line-img {
            width: 3px;
            height: 100%;
            position: absolute;
            right: -3px;
            top: 0;
            background-color: transparent;

            &.active {
                background-color: #2e8cf0;
            }

            &:hover {
                cursor: ew-resize;
                background-color: #2e8cf0;
            }
        }

        .visible-handle {
            position: absolute;
            background: #3a393e;
            padding: 10px 0;
            text-align: center;
            width: 18px;
            z-index: 1;
            cursor: auto;
            line-height: 24px;
            color: #aaaaaa;

            &:hover {
                background: #2b2a2e;
            }

            &.img {
                right: 0;
                top: 50%;
                transform: translate(100%, -50%);
                border-bottom-right-radius: 10px;
                border-top-right-radius: 10px;
            }

        }
    }
</style>
