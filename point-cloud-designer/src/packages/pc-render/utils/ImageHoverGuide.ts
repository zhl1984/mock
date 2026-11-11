import * as THREE from 'three';
import type Image2DRenderView from '../renderView/Image2DRenderView';
import type PointCloud from '../PointCloud';
import { Event } from '../config';
import { ImagePointProjection } from './imagePointProjection';

/** Shared visual only: six cameras must never leave six independent guide lines behind. */
const activeGuides = new WeakMap<PointCloud, ImageHoverGuide>();

export default class ImageHoverGuide {
    private overlay = new THREE.Group();
    private line = new THREE.Line(
        new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3)),
        new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false }),
    );
    private dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false }),
    );
    private projection?: ImagePointProjection;
    private geometry?: THREE.BufferGeometry;
    private matrixKey = '';
    private pending = 0;
    private cursor?: THREE.Vector2;

    constructor(private view: Image2DRenderView) {
        this.overlay.name = '__camera_hover_guide__';
        this.overlay.visible = false;
        this.line.frustumCulled = false;
        this.line.renderOrder = this.dot.renderOrder = 10000;
        this.overlay.add(this.line, this.dot);
        view.pointCloud.scene.add(this.overlay);
        view.container.addEventListener('pointermove', this.onMove);
        view.container.addEventListener('pointerleave', this.hide);
        view.container.addEventListener('pointerdown', this.hide);
        view.container.addEventListener('pointercancel', this.hide);
        view.container.addEventListener('wheel', this.hide, { passive: true });
        // Cloud replacement and layout changes are checked before the next main render.
        view.pointCloud.addEventListener(Event.RENDER_BEFORE, this.validate);
        view.pointCloud.addEventListener(Event.CLEAR_DATA, this.reset);
        window.addEventListener('blur', this.hide);
        window.addEventListener('scroll', this.hide, true);
        window.addEventListener('resize', this.hide);
    }

    /** Invalidate matching when a frame or calibration changes. */
    reset = () => {
        this.hide();
        this.projection = undefined;
        this.geometry = undefined;
        this.matrixKey = '';
    };

    /** Hide without altering selection, annotations, or any other camera's current guide. */
    hide = () => {
        if (this.pending) cancelAnimationFrame(this.pending);
        this.pending = 0;
        this.cursor = undefined;
        if (!this.overlay.visible) return;
        this.overlay.visible = false;
        if (activeGuides.get(this.view.pointCloud) === this)
            activeGuides.delete(this.view.pointCloud);
        this.view.pointCloud.render();
    };

    /** Remove handlers and GPU resources when the image view is unmounted. */
    destroy() {
        this.hide();
        const { view } = this;
        view.container.removeEventListener('pointermove', this.onMove);
        view.container.removeEventListener('pointerleave', this.hide);
        view.container.removeEventListener('pointerdown', this.hide);
        view.container.removeEventListener('pointercancel', this.hide);
        view.container.removeEventListener('wheel', this.hide);
        view.pointCloud.removeEventListener(Event.RENDER_BEFORE, this.validate);
        view.pointCloud.removeEventListener(Event.CLEAR_DATA, this.reset);
        window.removeEventListener('blur', this.hide);
        window.removeEventListener('scroll', this.hide, true);
        window.removeEventListener('resize', this.hide);
        view.pointCloud.scene.remove(this.overlay);
        this.line.geometry.dispose();
        this.line.material.dispose();
        this.dot.geometry.dispose();
        this.dot.material.dispose();
        this.projection = undefined;
    }

    /** Coalesce pointer events to one match per animation frame and preserve drag gestures. */
    private onMove = (event: PointerEvent) => {
        if (event.buttons || !this.view.isEnable() || !this.view.pointCloud.showImageHoverGuide)
            return this.hide();
        const rect = this.view.container.getBoundingClientRect();
        this.cursor = new THREE.Vector2(event.clientX - rect.left, event.clientY - rect.top);
        if (!this.pending) this.pending = requestAnimationFrame(this.update);
    };

    /** Never leave an old-frame endpoint visible while the image or point cloud changes. */
    private validate = () => {
        // 关闭时同时取消等待中的匹配，下一次渲染不能留下旧指示线。
        if (!this.view.pointCloud.showImageHoverGuide) return this.hide();
        const cloud = this.view.pointCloud.groupPoints.children[0] as THREE.Points | undefined;
        if (this.geometry && cloud?.geometry !== this.geometry) this.reset();
        if (!this.view.isEnable() || !this.view.container.getClientRects().length) this.hide();
    };

    /** Convert the transformed photo position back to original pixels, then match its point. */
    private update = () => {
        this.pending = 0;
        const { view } = this;
        if (!view.pointCloud.showImageHoverGuide) return this.hide();
        const cloud = view.pointCloud.groupPoints.children[0] as THREE.Points | undefined;
        if (!this.cursor || !view.img || !cloud?.geometry.getAttribute('position'))
            return this.hide();
        const pixel = this.cursor.clone();
        view.domToImg(pixel);
        // Letterboxing is outside the original image and has no corresponding 3D point.
        if (pixel.x < 0 || pixel.y < 0 || pixel.x >= view.imgSize.x || pixel.y >= view.imgSize.y)
            return this.hide();
        cloud.updateWorldMatrix(true, false);
        const matrixKey = [
            ...view.camera.matrixWorldInverse.elements,
            ...view.camera.projectionMatrix.elements,
            ...cloud.matrixWorld.elements,
        ].join(',');
        if (this.geometry !== cloud.geometry || this.matrixKey !== matrixKey) {
            this.projection = new ImagePointProjection(cloud, view.camera, view.imgSize);
            this.geometry = cloud.geometry;
            this.matrixKey = matrixKey;
        }
        // Small screen-space tolerance accommodates sparse lidar returns without inventing depth.
        const target = this.projection?.find(pixel, Math.min(80, 8 / view.getScale()));
        if (!target) return this.hide();
        const previous = activeGuides.get(view.pointCloud);
        if (previous !== this) previous?.hide();
        activeGuides.set(view.pointCloud, this);
        const position = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
        position.setXYZ(0, 0, 0, 0);
        position.setXYZ(1, target.x, target.y, target.z);
        position.needsUpdate = true;
        this.dot.position.copy(target);
        this.overlay.visible = true;
        view.pointCloud.render();
    };
}
