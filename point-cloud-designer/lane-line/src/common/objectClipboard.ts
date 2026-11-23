import * as THREE from 'three';
import { Box, MainRenderView } from 'pc-render';
import { Const, OPType, StatusType, type Editor, type IUserData } from 'pc-editor';
import { cloneDeep } from 'lodash';

interface ObjectSnapshot {
    kind: Box['geometryKind'];
    position: THREE.Vector3;
    scale: THREE.Vector3;
    rotation: THREE.Euler;
    color: THREE.Color;
    userData: IUserData;
}

/** Keep a value snapshot per editor, so changing frames or editing the source cannot change it. */
export class ObjectClipboard {
    private snapshot?: ObjectSnapshot;
    private cancelPreview?: () => void;
    private pointer?: { x: number; y: number };

    constructor(private editor: Editor) {}

    /** Editing permissions, ready resources and modal state apply equally to copy and paste. */
    canEdit(): boolean {
        const { state } = this.editor;
        return (
            state.modeConfig.op === OPType.EXECUTE &&
            !!state.modeConfig.actions.createObjectWith3 &&
            state.status === StatusType.Default &&
            state.frames[state.frameIndex]?.loadState === 'complete' &&
            !state.config.showSingleImgView
        );
    }

    /** Copy exactly one real 3D annotation; preserve the prior clipboard for invalid selections. */
    copy(): void {
        if (!this.canEdit()) return;
        const selection = this.editor.pc.selection;
        const box = selection[0];
        if (selection.length !== 1 || !(box instanceof Box)) return;
        this.snapshot = {
            kind: box.geometryKind,
            position: box.position.clone(),
            scale: box.scale.clone(),
            rotation: box.rotation.clone(),
            color: box.color.clone(),
            userData: cloneDeep(box.userData),
        };
    }

    /** Clipboard availability is independent of the currently selected object and frame. */
    canPaste(): boolean {
        return !!this.snapshot && this.canEdit();
    }

    /** Track the cursor before Ctrl+V, so the preview appears immediately at its current location. */
    rememberPointer = (event: MouseEvent): void => {
        this.pointer = { x: event.clientX, y: event.clientY };
    };

    /** Cancel only the pending placement; a frame change must retain the copied snapshot. */
    cancel(): void {
        this.cancelPreview?.();
    }

    /** Create an independent record and resolve identity against all target-frame annotations. */
    place(position: THREE.Vector3): Box | undefined {
        if (!this.snapshot || !this.canEdit()) return;
        const { editor, snapshot } = this;
        const frame = editor.getCurrentFrame();
        const data = cloneDeep(snapshot.userData);
        const occupied = (editor.dataManager.getFrameObject(frame.id) || []).some(
            (object) => object instanceof Box && object.userData.trackId === data.trackId,
        );
        // Record identity and provenance describe the new annotation, not its copied source.
        for (const key of [
            'id',
            'uuid',
            'version',
            'createdAt',
            'createdBy',
            'createdByName',
            'backId',
            'frontId',
            'confidence',
            'modelRun',
            'modelClass',
            'modelRunLabel',
            'isProjection',
            'pointN',
        ])
            delete data[key as keyof IUserData];
        if (occupied) {
            delete data.trackId;
            delete data.trackName;
        }
        const box = editor.createAnnotate3D(
            position.clone(),
            snapshot.scale.clone(),
            snapshot.rotation.clone(),
            data,
        );
        box.userData.annotateSource = 'manual';
        box.userData.resultStatus = Const.True_Value;
        box.userData.sourceId = editor.state.config.withoutTaskId;
        box.color.copy(snapshot.color);
        // Reusing an existing track must not add an undo command that removes that track later.
        editor.cmdManager.withGroup(() => {
            if (
                editor.state.isSeriesFrame &&
                !editor.trackManager.hasTrackObject(box.userData.trackId)
            ) {
                editor.cmdManager.execute('add-track', {
                    trackId: box.userData.trackId,
                    trackName: box.userData.trackName,
                    classId: box.userData.classId,
                    classType: box.userData.classType,
                });
            }
            editor.cmdManager.execute('add-object', box);
            editor.cmdManager.execute('select-object', box);
        });
        editor.state.config.showClassView = true;
        return box;
    }

    /** Preview at the source center's horizontal plane; committing never changes its dimensions. */
    paste(): Promise<void> | undefined {
        if (!this.canPaste() || !this.snapshot) return;
        this.cancel();
        const { editor, snapshot } = this;
        const view = editor.pc.renderViews.find((item) => item instanceof MainRenderView);
        if (!(view instanceof MainRenderView)) return;
        const frame = editor.getCurrentFrame();
        const material = new THREE.LineBasicMaterial({
            color: snapshot.color,
            depthTest: false,
            toneMapped: false,
        });
        const preview = new THREE.LineSegments(new Box(snapshot.kind).geometry, material);
        preview.name = '__object_paste_preview__';
        preview.position.copy(snapshot.position);
        preview.scale.copy(snapshot.scale);
        preview.rotation.copy(snapshot.rotation);
        preview.visible = false;
        editor.pc.scene.add(preview);
        const overlay = document.createElement('div');
        Object.assign(overlay.style, {
            position: 'absolute',
            inset: '0',
            zIndex: '4',
            cursor: 'crosshair',
        });
        overlay.dataset.objectPaste = 'true';
        view.container.appendChild(overlay);
        const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -snapshot.position.z);
        const raycaster = new THREE.Raycaster();
        // A session owns only this overlay/material; shared cuboid geometry stays alive.
        return new Promise<void>((resolve) => {
            const move = (event: MouseEvent): void => {
                this.rememberPointer(event);
                const bounds = view.renderer.domElement.getBoundingClientRect();
                const x = event.clientX - bounds.left;
                const y = event.clientY - bounds.top;
                const inside = x >= 0 && y >= 0 && x <= bounds.width && y <= bounds.height;
                raycaster.setFromCamera(
                    new THREE.Vector2((x / bounds.width) * 2 - 1, 1 - (y / bounds.height) * 2),
                    view.camera,
                );
                const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
                preview.visible = inside && !!hit && view.isEnable();
                if (preview.visible && hit) preview.position.copy(hit);
                preview.updateMatrixWorld(true);
                editor.pc.render();
            };
            const cleanup = (): void => {
                document.removeEventListener('mousemove', move);
                window.removeEventListener('blur', cleanup);
                overlay.remove();
                editor.pc.scene.remove(preview);
                material.dispose();
                this.cancelPreview = undefined;
                editor.pc.render();
                resolve();
            };
            this.cancelPreview = cleanup;
            document.addEventListener('mousemove', move);
            window.addEventListener('blur', cleanup);
            overlay.addEventListener('mousedown', (event) => event.stopPropagation());
            overlay.addEventListener('click', (event) => {
                event.stopPropagation();
                if (event.button !== 0 || editor.getCurrentFrame() !== frame) return;
                move(event);
                if (!preview.visible) return;
                try {
                    this.place(preview.position);
                } finally {
                    cleanup();
                }
            });
            if (this.pointer)
                move(
                    new MouseEvent('mousemove', {
                        clientX: this.pointer.x,
                        clientY: this.pointer.y,
                    }),
                );
        });
    }
}

const clipboards = new WeakMap<Editor, ObjectClipboard>();

/** One clipboard lives for the mounted 3D workbench and survives its frame changes. */
export function getObjectClipboard(editor: Editor): ObjectClipboard {
    let clipboard = clipboards.get(editor);
    if (!clipboard) {
        clipboard = new ObjectClipboard(editor);
        clipboards.set(editor, clipboard);
    }
    return clipboard;
}

/** Leaving the workbench releases previews and source data rather than leaking them to another task. */
export function disposeObjectClipboard(editor: Editor): void {
    clipboards.get(editor)?.cancel();
    clipboards.delete(editor);
}
