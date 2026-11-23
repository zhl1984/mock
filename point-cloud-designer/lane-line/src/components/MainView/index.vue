<template>
    <div class="main-view">
        <img
            class="lane-main-image"
            :src="laneLineMainImage"
            :style="{ transform: imageTransform }"
            alt="车道线主视图"
            draggable="false"
        />
        <div
            ref="dom"
            class="lane-main-canvas"
            :class="{ 'lane-main-canvas--dragging': dragging }"
            @wheel.capture.prevent.stop="zoomImage"
            @pointerdown.capture="startImageDrag"
            @pointermove.capture="moveImage"
            @lostpointercapture="stopImageDrag"
        ></div>
        <Labels :data="state.labels" v-show="editor.state.config.showLabel" />
        <Labels :data="state.lineLabels" />
        <!-- <Annotation :data="state.annotations" v-show="editor.state.config.showAnnotation" /> -->
        <slot name="info" v-if="$slots.info"></slot>
        <Info v-else />
        <Image2DMax />
        <slot name="editClass" v-if="$slots.editClass"></slot>
    </div>
</template>

<script setup lang="ts">
    import { onMounted, onBeforeUnmount, ref, reactive, computed } from 'vue';
    import { MainRenderView, Event } from 'pc-render';
    import { useInjectEditor } from '../../state';
    import * as _ from 'lodash';
    import * as THREE from 'three';

    import Labels from './Labels.vue';
    import Annotation from './Annotation.vue';
    import Info from './Info.vue';
    import Image2DMax from '../ImgView/Image2DMax.vue';
    import { getObjectClipboard, disposeObjectClipboard } from '../../common/objectClipboard';
    import { formatObjectLabel } from '../../common/labelDisplay';
    import { bindCuboidResize } from '../../common/cuboidResize';
    import { laneLineMainImage } from '../../common/laneLineImages';

    import { IUserData, IClassType, StatusType } from 'pc-editor';

    interface ILabel {
        name: string;
        x: number;
        y: number;
        scale: number;
    }

    let dom = ref<HTMLDivElement | null>(null);
    let editor = useInjectEditor();
    let pc = editor.pc;
    let view = {} as MainRenderView;
    let clearCuboidResize: (() => void) | undefined;
    const viewport = reactive({ scale: 1, x: 0, y: 0 });
    const dragging = ref(false);
    let drag: { id: number; x: number; y: number } | undefined;
    const imageTransform = computed(
        () => `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
    );
    let state = reactive({
        labels: [] as ILabel[],
        lineLabels: [] as ILabel[],
        annotations: [] as any[],
    });

    let classTypeMap = computed(() => {
        let map = {} as Record<string, IClassType>;
        editor.state.classTypes.forEach((e) => {
            map[e.name] = e;
        });
        return map;
    });

    // let updateAnnotation = () => {
    //     if (!editor.state.config.showAnnotation) return;
    //     let data = editor.state.annotationInfos;
    //     let camera = view.camera;
    //     let matrix = new THREE.Matrix4();
    //     matrix.copy(camera.projectionMatrix);
    //     matrix.multiply(camera.matrixWorldInverse);

    //     let object3d = editor.pc.getAnnotate3D();
    //     let idMap: Record<string, THREE.Object3D> = {};
    //     object3d.forEach((obj) => {
    //         idMap[obj.uuid] = obj;
    //     });

    //     let annotations = [] as any[];
    //     let pos = new THREE.Vector3();
    //     data.forEach((e) => {
    //         if (e.position) {
    //             pos.copy(e.position);
    //         } else if (e.objectId) {
    //             let obj = idMap[e.objectId];
    //             if (!obj) return;
    //             pos.copy(obj.position);
    //         }

    //         pos.applyMatrix4(matrix);

    //         pos.x = ((pos.x + 1) / 2) * view.width;
    //         pos.y = (-(pos.y - 1) / 2) * view.height;

    //         let obj = {
    //             name: e.msg,
    //             x: pos.x,
    //             y: pos.y,
    //             scale: 1,
    //         };
    //         annotations.push(obj);
    //     });

    //     state.annotations = annotations;
    // };

    let updateLabel = () => {
        // if (!editor.state.config.showLabel) return;
        let measureLineObjects = editor.pc.groupTrack;
        let camera = view.camera;
        let matrix = new THREE.Matrix4();
        matrix.copy(camera.projectionMatrix);
        matrix.multiply(camera.matrixWorldInverse);

        let objects = pc.getDisplayedAnnotate3D();

        let list: ILabel[] = [];
        let list1: ILabel[] = [];
        let pos = new THREE.Vector3();
        let pos1 = new THREE.Vector3();

        if (measureLineObjects.visible) {
            measureLineObjects.children.forEach((e) => {
                if (!e.visible) return;
                const size = e.scale.x;
                pos.set(0, 0, 0);
                pos.applyMatrix4(e.matrixWorld);
                pos.x += size;
                pos.applyMatrix4(matrix);
                pos.x = ((pos.x + 1) / 2) * view.width;
                pos.y = (-(pos.y - 1) / 2) * view.height;
                if (Math.abs(pos.z) > 1) return;
                let obj = {
                    name: size + 'm',
                    x: pos.x,
                    y: pos.y - 6,
                    scale: 1,
                };
                list1.push(obj);
            });
        }

        if (editor.state.config.showLabel) {
            objects.forEach((e) => {
                if (!e.visible) return;
                pos.set(0, 0, 0);
                pos.applyMatrix4(e.matrixWorld);
                pos.applyMatrix4(matrix);
                pos.x = ((pos.x + 1) / 2) * view.width;
                pos.y = (-(pos.y - 1) / 2) * view.height;
                // pos.z = 0;

                if (Math.abs(pos.z) > 1) return;

                // let subId = (userData.id + '').slice(-4);
                let obj = {
                    name: formatObjectLabel(editor, e),
                    x: pos.x,
                    y: pos.y,
                    scale: 1,
                };
                if (obj.name) list.push(obj);
            });
        }
        state.labels = list;
        state.lineLabels = list1;
    };

    function update() {
        updateLabel();
        // updateAnnotation();
    }

    /** 更新图片与投影，保留画布对象的选取和绘制坐标。 */
    function setViewport(scale: number, x: number, y: number) {
        Object.assign(viewport, { scale, x, y });
        view.setImageViewport(scale, x, y);
    }

    /** 以指针所在的图像位置为锚点缩放。 */
    function zoomImage(event: WheelEvent) {
        const bounds = dom.value?.getBoundingClientRect();
        if (!bounds || event.deltaY === 0) return;
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1;
        const scale = Math.min(8, Math.max(0.5, viewport.scale * Math.exp(-event.deltaY * unit * 0.002)));
        if (scale === viewport.scale) return;
        const ratio = scale / viewport.scale;
        const x = event.clientX - bounds.left;
        const y = event.clientY - bounds.top;
        setViewport(scale, x - (x - viewport.x) * ratio, y - (y - viewport.y) * ratio);
    }

    /** 左键拖动画布空白处，保留绘制和对象操作。 */
    function startImageDrag(event: PointerEvent) {
        const canvas = view.renderer?.domElement;
        if (
            !dom.value || event.target !== canvas || !event.isPrimary || event.button !== 0 ||
            editor.state.status !== StatusType.Default || editor.state.config.activeTranslate
        ) return;
        const { left, top } = canvas.getBoundingClientRect();
        if (view.getObjectByCanvas(new THREE.Vector2(event.clientX - left, event.clientY - top))) return;
        event.preventDefault();
        event.stopPropagation();
        dom.value.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        dragging.value = true;
    }

    /** 指针捕获允许拖出画布边界，松手后由 lostpointercapture 恢复。 */
    function moveImage(event: PointerEvent) {
        if (drag?.id !== event.pointerId) return;
        setViewport(viewport.scale, viewport.x + event.clientX - drag.x, viewport.y + event.clientY - drag.y);
        drag.x = event.clientX;
        drag.y = event.clientY;
    }

    function stopImageDrag() {
        drag = undefined;
        dragging.value = false;
    }

    onMounted(() => {
        if (dom.value) {
            // 保留原画布交互层，底图由用户提供的主视图显示。
            pc.groupPoints.visible = false;
            view = new MainRenderView(dom.value, pc, { name: 'main-view' });
            pc.addRenderView(view);
            clearCuboidResize = bindCuboidResize(editor, view);
        }
        view.addEventListener(Event.RENDER_AFTER, update);
        document.addEventListener('mousemove', getObjectClipboard(editor).rememberPointer);
    });
    onBeforeUnmount(() => {
        clearCuboidResize?.();
        document.removeEventListener('mousemove', getObjectClipboard(editor).rememberPointer);
        disposeObjectClipboard(editor);
        view.removeEventListener(Event.RENDER_AFTER, update);
    });
</script>

<style lang="less">
    .main-view {
        height: 100%;
        position: relative;
        overflow: hidden;
    }

    .lane-main-image {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
        transform-origin: top left;
    }

    .lane-main-canvas {
        position: relative;
        width: 100%;
        height: 100%;
    }

    .lane-main-canvas--dragging {
        cursor: grabbing;
    }

    .main-view-tool {
        position: absolute;
        right: 6px;
        top: 6px;
        width: 32px;
        background: #333333;
        border-radius: 4px;
        z-index: 1;

        .item {
            display: inline-block;
            width: 32px;
            height: 32px;
            font-size: 18px;
            padding: 6px;
            border-radius: 4px;
            background: #333333;
            color: white;
            cursor: pointer;

            &:hover,
            &.active {
                background: #ffffff4d;
            }
        }
    }
</style>
