import { IObject, ObjectType, utils } from 'pc-editor';
import type { IDemoManifest } from './demoTypes';

const TRIAL_BASE = `${import.meta.env.BASE_URL}trial`;
const FRAME_IDS = Array.from({ length: 16 }, (_, index) => String(index).padStart(2, '0'));
const SAMPLE_WINDOW_SIZE = 8;
const CAMERA_COUNT = 4;
const TRIAL_SEED_RESULT = `${TRIAL_BASE}/result/00.json`;

/** Map Xtreme1 / nuScenes-style names onto the current 26-label catalog. */
const CLASS_NAME_MAP: Record<string, { classId: string; classType: string }> = {
    // Chinese (common Xtreme1 UI labels)
    小汽车: { classId: 'REGULAR_VEHICLE', classType: 'REGULAR_VEHICLE' },
    轿车: { classId: 'REGULAR_VEHICLE', classType: 'REGULAR_VEHICLE' },
    卡车: { classId: 'TRUCK', classType: 'TRUCK' },
    大卡: { classId: 'TRUCK', classType: 'TRUCK' },
    行人: { classId: 'PEDESTRIAN', classType: 'PEDESTRIAN' },
    直立的人: { classId: 'PEDESTRIAN', classType: 'PEDESTRIAN' },
    交通锥: { classId: 'CONSTRUCTION_CONE', classType: 'CONSTRUCTION_CONE' },
    锥桶: { classId: 'CONSTRUCTION_CONE', classType: 'CONSTRUCTION_CONE' },
    自行车: { classId: 'BICYCLE', classType: 'BICYCLE' },
    公交车: { classId: 'BUS', classType: 'BUS' },
    // English
    car: { classId: 'REGULAR_VEHICLE', classType: 'REGULAR_VEHICLE' },
    vehicle: { classId: 'REGULAR_VEHICLE', classType: 'REGULAR_VEHICLE' },
    truck: { classId: 'TRUCK', classType: 'TRUCK' },
    pedestrian: { classId: 'PEDESTRIAN', classType: 'PEDESTRIAN' },
    traffic_cone: { classId: 'CONSTRUCTION_CONE', classType: 'CONSTRUCTION_CONE' },
    trafficcone: { classId: 'CONSTRUCTION_CONE', classType: 'CONSTRUCTION_CONE' },
    bicycle: { classId: 'BICYCLE', classType: 'BICYCLE' },
    bus: { classId: 'BUS', classType: 'BUS' },
};

export interface ITrialFrameMeta {
    id: string;
    name: string;
    timestamp: number;
    pcd: string;
    cameraConfig: string;
    images: string[];
}

type TrialClipDef = {
    id: string;
    name: string;
    prefix: string;
    frameIds: string[];
};

const TRIAL_CLIPS: TrialClipDef[] = [
    {
        id: 'trial-clip-001',
        name: '样本1',
        prefix: 'trial',
        frameIds: FRAME_IDS,
    },
    {
        id: 'trial-clip-002',
        name: '样本2',
        prefix: 'trial-c2',
        frameIds: FRAME_IDS.slice(0, SAMPLE_WINDOW_SIZE),
    },
    {
        id: 'trial-clip-003',
        name: '样本3',
        prefix: 'trial-c3',
        frameIds: FRAME_IDS.slice(SAMPLE_WINDOW_SIZE),
    },
];

function buildTrialFrame(fid: string, timestamp: number, idPrefix = 'trial'): ITrialFrameMeta {
    return {
        id: `${idPrefix}-${fid}`,
        name: fid,
        timestamp,
        pcd: `${TRIAL_BASE}/lidar_point_cloud_0/${fid}.pcd`,
        cameraConfig: `${TRIAL_BASE}/camera_config/${fid}.json`,
        images: Array.from({ length: CAMERA_COUNT }, (_, cam) =>
            `${TRIAL_BASE}/camera_image_${cam}/${fid}.jpg`,
        ),
    };
}

function buildTrialClipFrames(clip: TrialClipDef): ITrialFrameMeta[] {
    return clip.frameIds.map((fid) => buildTrialFrame(fid, Number(fid), clip.prefix));
}

export function buildTrialManifest(): IDemoManifest & { frames: ITrialFrameMeta[] } {
    const clips = TRIAL_CLIPS.map((clip) => ({
        id: clip.id,
        name: clip.name,
        frames: buildTrialClipFrames(clip),
    }));
    const primaryClip = clips[0];

    return {
        taskId: 'trial-task-001',
        taskName: 'Xtreme1 融合试用任务',
        sceneId: primaryClip.id,
        sceneName: primaryClip.name,
        datasetId: 'trial-dataset',
        datasetName: 'Xtreme1 融合试用集',
        isSeriesFrame: true,
        stackNeighbor: 1,
        frames: primaryClip.frames,
        clips,
    };
}

export function mapTrialClassName(raw?: string): { classId: string; classType: string } | null {
    if (!raw) return null;
    const key = raw.trim();
    if (!key) return null;
    return CLASS_NAME_MAP[key] || CLASS_NAME_MAP[key.toLowerCase()] || null;
}

/** When annotation has no class, infer from 3D box size (trial sample is car-sized). */
function inferClassFromSize(size?: { x: number; y: number; z: number }) {
    if (!size) return { classId: 'REGULAR_VEHICLE', classType: 'REGULAR_VEHICLE' };
    const len = Math.max(size.x, size.y, size.z);
    if (len < 1.2) {
        return { classId: 'CONSTRUCTION_CONE', classType: 'CONSTRUCTION_CONE' };
    }
    if (len < 2.2 && size.z > 1.2) {
        return { classId: 'PEDESTRIAN', classType: 'PEDESTRIAN' };
    }
    if (len > 6) return { classId: 'TRUCK', classType: 'TRUCK' };
    return { classId: 'REGULAR_VEHICLE', classType: 'REGULAR_VEHICLE' };
}

function convertTrialObject(obj: any): IObject {
    const mapped =
        mapTrialClassName(obj.classType) ||
        mapTrialClassName(obj.modelClass) ||
        inferClassFromSize(obj.size3D);

    return {
        uuid: obj.id || obj.frontId,
        frontId: obj.frontId || obj.id,
        backId: obj.id,
        objType: ObjectType.TYPE_3D_BOX,
        classId: mapped.classId,
        classType: mapped.classType,
        trackId: obj.trackId || '',
        trackName: String(obj.trackName ?? ''),
        center3D: obj.center3D || { x: 0, y: 0, z: 0 },
        size3D: obj.size3D || { x: 1, y: 1, z: 1 },
        rotation3D: obj.rotation3D || { x: 0, y: 0, z: 0 },
        viewIndex: 0,
        points: obj.points || [],
        attrs: obj.attrs || {},
        pointN: obj.pointN || 0,
        isProjection: !!obj.isProjection,
        modelClass: obj.modelClass || '',
        modelRun: obj.modelRun || '',
        modelRunLabel: obj.modelRunLabel || '',
        annotateSource: 'keyframe',
        geometryType: 'cuboid',
    } as IObject;
}

function cloneTrialObject(obj: IObject): IObject {
    return JSON.parse(JSON.stringify(obj)) as IObject;
}

function offsetTrialObject(obj: IObject, frameIndex: number): IObject {
    if (frameIndex <= 0) return obj;
    const center = obj.center3D || { x: 0, y: 0, z: 0 };
    const rotation = obj.rotation3D || { x: 0, y: 0, z: 0 };
    const driftX = frameIndex * 0.45;
    const driftY = Math.sin(frameIndex / 3) * 0.3;
    const driftZ = Math.sin(frameIndex / 5) * 0.03;

    obj.center3D = {
        ...center,
        x: center.x + driftX,
        y: center.y + driftY,
        z: center.z + driftZ,
    } as any;
    obj.rotation3D = {
        ...rotation,
        z: rotation.z + frameIndex * 0.02,
    } as any;
    return obj;
}

function buildTrialFrameObjects(
    seedObjects: IObject[],
    clipPrefix: string,
    frameId: string,
    frameIndex: number,
): IObject[] {
    return seedObjects.map((obj, i) => {
        const converted = cloneTrialObject(obj);
        const trackBase = String(converted.trackId || converted.frontId || converted.uuid || 'obj');
        converted.uuid = `${trackBase}-${clipPrefix}-${frameId}-${i}`;
        converted.frontId = converted.uuid;
        converted.trackId = `${trackBase}-${clipPrefix}`;
        return offsetTrialObject(converted, frameIndex);
    });
}

async function loadTrialSeedObjects(): Promise<IObject[]> {
    try {
        const res = await fetch(TRIAL_SEED_RESULT);
        if (!res.ok) return [];
        const json = await res.json();
        const objects = json?.result?.objects || json?.objects || [];
        return (objects as any[]).map((obj) => convertTrialObject(obj));
    } catch {
        return [];
    }
}

export async function loadTrialAnnotations(): Promise<{
    objectsMap: Record<string, IObject[]>;
    classificationMap: Record<string, any>;
}> {
    const objectsMap: Record<string, IObject[]> = {};
    const classificationMap: Record<string, any> = {};
    const seedObjects = await loadTrialSeedObjects();

    TRIAL_CLIPS.forEach((clip) => {
        clip.frameIds.forEach((fid) => {
            const frameId = `${clip.prefix}-${fid}`;
            objectsMap[frameId] = buildTrialFrameObjects(
                seedObjects,
                clip.prefix,
                frameId,
                Number(fid),
            );
            classificationMap[frameId] = {};
        });
    });

    return { objectsMap, classificationMap };
}

export async function loadTrialViewConfig(frame: ITrialFrameMeta) {
    const cameraInfo = await fetch(frame.cameraConfig).then((r) => {
        if (!r.ok) throw new Error(`camera_config ${frame.cameraConfig} -> ${r.status}`);
        return r.json();
    });

    const fileConfig = [
        {
            dirName: 'lidar_point_cloud_0',
            name: frame.name,
            url: frame.pcd,
        },
        ...frame.images.map((url, index) => ({
            dirName: `camera_image_${index}`,
            name: `cam_${index}`,
            url,
        })),
    ];

    return utils.createViewConfig(fileConfig, cameraInfo);
}
