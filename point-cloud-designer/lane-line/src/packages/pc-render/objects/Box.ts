import * as THREE from 'three';
import { Intersect } from '../type';
import { get } from '../utils/tempVar';
import { AnnotateType } from '../type';
import { ObjectType } from 'pc-editor';
import {
    GeometryKind,
    getGeometryForKind,
    normalizeGeometryKind,
} from './geometryKinds';

let defaultMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
});

let dashedMaterial = new THREE.LineDashedMaterial({
    color: 0xffffff,
    linewidth: 1,
    scale: 1,
    dashSize: 0.1,
    gapSize: 0.1,
});

interface IEditConfig {
    resize: boolean;
}

export default class Box extends THREE.LineSegments {
    dashed: boolean = false;
    dashedMaterial: THREE.LineDashedMaterial = dashedMaterial;
    annotateType: AnnotateType;
    editConfig: IEditConfig = { resize: true };
    color: THREE.Color;
    objectType = ObjectType.TYPE_3D_BOX;
    geometryKind: GeometryKind = 'cuboid';

    constructor(kind: GeometryKind = 'cuboid') {
        super(getGeometryForKind(kind), defaultMaterial);

        this.type = 'Box3Helper';
        this.annotateType = AnnotateType.ANNOTATE_3D;
        this.color = new THREE.Color();
        this.geometryKind = kind;
        (this.userData as any).geometryType = kind;
    }

    setGeometryKind(kind: GeometryKind | string) {
        const normalized = normalizeGeometryKind(kind);
        this.geometryKind = normalized;
        this.geometry = getGeometryForKind(normalized);
        (this.userData as any).geometryType = normalized;
        return this;
    }

    raycast(raycaster: THREE.Raycaster, intersects: Intersect[]) {
        if (!this.visible) return;

        let geometry = this.geometry;
        const matrixWorld = this.matrixWorld;

        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        let _sphere = get(THREE.Sphere, 0).copy(geometry.boundingSphere as any);
        _sphere.applyMatrix4(matrixWorld);

        if (raycaster.ray.intersectsSphere(_sphere) === false) return;

        let _inverseMatrix = get(THREE.Matrix4, 0).copy(matrixWorld).invert();
        let _ray = get(THREE.Ray, 0).copy(raycaster.ray).applyMatrix4(_inverseMatrix);

        if (geometry.boundingBox === null) geometry.computeBoundingBox();

        if (_ray.intersectsBox(geometry.boundingBox as any) === false) return;
        else {
            let pos = get(THREE.Vector3, 0).set(0, 0, 0).applyMatrix4(matrixWorld);
            let distance = pos.distanceTo(raycaster.ray.origin);
            intersects.push({ object: this, distance, point: pos });
        }
    }
}
