import {
    BusinessManager as BaseBusinessManager,
    IDataResource,
    IFrame,
    IObject,
    AttrType,
    IClassType,
    IAttr,
    IGeometryKind,
    utils,
} from 'pc-editor';
import Editor from './Editor';
import { loadLocalAnnotations, setActiveClipId, setActiveDatasetKey } from './demoStore';
import { resolveDemoDataset, type DemoDatasetKey } from './datasetSelect';
import type { IDemoClassesFile, IDemoClip, IDemoManifest, IDemoManifestFrame } from './demoTypes';
import { resolveDemoClips } from './demoTypes';
import {
    applyTaskProfileToManifest,
    getTaskProfile,
    resolveDemoTaskType,
    type DemoTaskType,
} from './taskProfile';
import { buildTrialManifest, loadTrialAnnotations, loadTrialViewConfig } from './trialDataset';

export type { IDemoManifest, IDemoClassesFile, IDemoManifestFrame };

const GEO_KINDS: IGeometryKind[] = ['cuboid', 'cylinder', 'cone', 'prism'];
const DEMO_BASE = `${import.meta.env.BASE_URL}demo`;

type AnnotationBundle = {
    objectsMap: Record<string, IObject[]>;
    classificationMap: Record<string, any>;
    frameFlags?: Record<string, { isKeyframe?: boolean }>;
};

function asGeometry(value?: string): IGeometryKind {
    if (value && (GEO_KINDS as string[]).includes(value)) return value as IGeometryKind;
    return 'cuboid';
}

function filterAnnotationsForFrames(
    source: AnnotationBundle,
    frames: IDemoManifestFrame[],
): AnnotationBundle {
    const objectsMap: Record<string, IObject[]> = {};
    const classificationMap: Record<string, any> = {};
    const frameFlags: Record<string, { isKeyframe?: boolean }> = {};
    frames.forEach((f) => {
        objectsMap[f.id] = JSON.parse(JSON.stringify(source.objectsMap[f.id] || [])) as IObject[];
        classificationMap[f.id] = source.classificationMap[f.id] || {};
        if (source.frameFlags?.[f.id]) {
            frameFlags[f.id] = { ...source.frameFlags[f.id] };
        }
    });
    return { objectsMap, classificationMap, frameFlags };
}

export default class MockBusinessManager extends BaseBusinessManager {
    editor: Editor;
    manifest: IDemoManifest | null = null;
    datasetKey: DemoDatasetKey = 'trial';
    clips: IDemoClip[] = [];
    clipIndex = 0;
    taskId = '';
    taskName = '';
    taskType: DemoTaskType = 'SEQUENCE_4D';
    /** Seed annotations for the whole task (all clips); local drafts override per clip. */
    private seedAnnotations: AnnotationBundle = {
        objectsMap: {},
        classificationMap: {},
        frameFlags: {},
    };
    private annotations: AnnotationBundle = {
        objectsMap: {},
        classificationMap: {},
        frameFlags: {},
    };

    constructor(editor: Editor) {
        super(editor);
        this.editor = editor;
    }

    get currentClip(): IDemoClip | null {
        return this.clips[this.clipIndex] || null;
    }

    get clipCount(): number {
        return this.clips.length;
    }

    async bootstrap() {
        // Enable demo mode before clip state is applied so Header clip nav can react immediately.
        (this.editor.bsState as any).demoMode = true;
        this.editor.bsState.recordId = 'demo-record';

        const query = (this.editor.bsState.query || {}) as Record<string, string>;
        this.datasetKey = resolveDemoDataset(query);
        setActiveDatasetKey(this.datasetKey);

        const classesFile = (await fetch(`${DEMO_BASE}/classes.json`).then((r) =>
            r.json(),
        )) as IDemoClassesFile;

        let manifest: IDemoManifest;
        let annotationsFile: AnnotationBundle;

        if (this.datasetKey === 'trial') {
            manifest = buildTrialManifest();
            annotationsFile = await loadTrialAnnotations();
        } else {
            const [m, a] = await Promise.all([
                fetch(`${DEMO_BASE}/manifest.json`).then((r) => r.json()) as Promise<IDemoManifest>,
                fetch(`${DEMO_BASE}/annotations.json`).then((r) => r.json()),
            ]);
            manifest = m;
            annotationsFile = {
                objectsMap: a.objectsMap || {},
                classificationMap: a.classificationMap || {},
                frameFlags: a.frameFlags || {},
            };
        }

        this.taskType = resolveDemoTaskType(query);
        manifest = applyTaskProfileToManifest(manifest, this.taskType);
        const profile = getTaskProfile(this.taskType);

        this.manifest = manifest;
        this.clips = resolveDemoClips(manifest);
        this.taskId = query.taskId || manifest.taskId || manifest.datasetId || 'demo-task';
        this.taskName = profile.label;
        this.seedAnnotations = {
            objectsMap: annotationsFile.objectsMap || {},
            classificationMap: annotationsFile.classificationMap || {},
            frameFlags: annotationsFile.frameFlags || {},
        };

        const { classTypes, aliases } = this.normalizeClasses(classesFile.classes || []);
        this.editor.setClassTypes(classTypes);
        aliases.forEach(({ aliasId, targetId }) => {
            const target = this.editor.getClassType(targetId);
            if (target) this.editor.classMap.set(aliasId, target);
        });
        this.registerTrialClassAliases();

        this.editor.state.classifications = [];
        this.editor.state.isSeriesFrame = profile.isSeriesFrame;
        this.editor.bsState.datasetId = manifest.datasetId;
        this.editor.bsState.datasetName = manifest.datasetName;
        this.editor.bsState.recordId = 'demo-record';
        (this.editor.bsState as any).demoDataset = this.datasetKey;
        (this.editor.bsState as any).demoTaskId = this.taskId;
        (this.editor.bsState as any).demoTaskName = this.taskName;
        (this.editor.bsState as any).demoTaskType = this.taskType;
        Object.assign(this.editor.bsState.user, {
            id: 'demo-user',
            nickname: 'Demo 标注员',
            username: 'demo',
        });

        const initialClip = Math.max(
            0,
            Math.min(this.clips.length - 1, Number(query.clip || query.clipIndex || 0) || 0),
        );
        await this.applyClip(initialClip, false);

        return {
            manifest,
            frames: this.editor.state.frames,
            classTypes,
            datasetKey: this.datasetKey,
            clips: this.clips,
            clipIndex: this.clipIndex,
        };
    }

    /**
     * Switch to another clip in the same task.
     * Caller should persist current clip annotations before calling.
     */
    async applyClip(clipIndex: number, clearEditorState = true) {
        if (clipIndex < 0 || clipIndex >= this.clips.length) {
            throw new Error(`clipIndex out of range: ${clipIndex}`);
        }

        if (clearEditorState) {
            this.editor.reset();
            this.editor.clear();
            this.editor.trackManager.clear();
            this.editor.cmdManager.reset();
            this.editor.setCurrentTrack('', '');
        }

        this.clipIndex = clipIndex;
        const clip = this.clips[clipIndex];
        setActiveClipId(clip.id);

        const local = await loadLocalAnnotations();
        if (local?.objectsMap) {
            this.annotations = {
                objectsMap: local.objectsMap,
                classificationMap: local.classificationMap || {},
                frameFlags: local.frameFlags || {},
            };
        } else {
            this.annotations = filterAnnotationsForFrames(this.seedAnnotations, clip.frames);
        }

        if (this.manifest) {
            this.manifest.sceneId = clip.id;
            this.manifest.sceneName = clip.name;
            this.manifest.frames = clip.frames;
        }

        this.editor.bsState.seriesFrameId = clip.id;
        (this.editor.bsState as any).demoClipId = clip.id;
        (this.editor.bsState as any).demoClipName = clip.name;
        (this.editor.bsState as any).demoClipIndex = clipIndex;
        (this.editor.bsState as any).demoClipCount = this.clips.length;

        const frames: IFrame[] = clip.frames.map((f, index) => ({
            id: f.id,
            datasetId: this.manifest!.datasetId,
            teamId: '',
            pointsUrl: f.pcd,
            queryTime: new Date(f.timestamp).toISOString(),
            loadState: '',
            needSave: false,
            classifications: [],
            dataStatus: 'VALID',
            annotationStatus: 'NOT_ANNOTATED',
            skipped: false,
            isKeyframe: this.annotations.frameFlags?.[f.id]?.isKeyframe ?? index === 0,
            // @ts-ignore demo extras
            name: f.name,
            // @ts-ignore
            sortNo: index + 1,
            // @ts-ignore
            totalFrameCount: clip.frames.length,
            // @ts-ignore
            frameNo: f.name,
            // @ts-ignore
            timestamp: f.timestamp,
        }));
        this.editor.setFrames(frames);
        this.editor.bsState.query.totalFrameCount = `${frames.length}`;
        this.editor.bsState.query.frameTotal = `${frames.length}`;
        return { clip, frames };
    }

    canGoPrevClip() {
        return this.clipIndex > 0;
    }

    canGoNextClip() {
        return this.clipIndex < this.clips.length - 1;
    }

    private registerTrialClassAliases() {
        const extras: Array<[string, string]> = [
            ['小汽车', 'REGULAR_VEHICLE'],
            ['轿车', 'REGULAR_VEHICLE'],
            ['卡车', 'TRUCK'],
            ['大卡', 'TRUCK'],
            ['行人', 'PEDESTRIAN'],
            ['直立的人', 'PEDESTRIAN'],
            ['交通锥', 'CONSTRUCTION_CONE'],
            ['锥桶', 'CONSTRUCTION_CONE'],
            ['自行车', 'BICYCLE'],
            ['公交车', 'BUS'],
            ['Car', 'REGULAR_VEHICLE'],
            ['Truck', 'TRUCK'],
            ['Pedestrian', 'PEDESTRIAN'],
            ['Traffic_cone', 'CONSTRUCTION_CONE'],
            ['Bicycle', 'BICYCLE'],
            ['Bus', 'BUS'],
        ];
        extras.forEach(([alias, targetId]) => {
            const target = this.editor.getClassType(targetId);
            if (target) this.editor.classMap.set(alias, target);
        });
    }

    normalizeClasses(list: IDemoClassesFile['classes']): {
        classTypes: IClassType[];
        aliases: { aliasId: string; targetId: string }[];
    } {
        const aliases: { aliasId: string; targetId: string }[] = [];
        const canonical = list.filter((cls) => {
            if (cls.aliasOf) {
                aliases.push({ aliasId: cls.id, targetId: cls.aliasOf });
                return false;
            }
            return true;
        });

        const classTypes = canonical.map((cls) => {
            const classId = cls.id;
            const attrs: IAttr[] = (cls.attrs || []).map((attr) => ({
                id: attr.id,
                name: attr.name,
                classId,
                label: attr.label || attr.name,
                required: !!attr.required,
                type: (attr.type as AttrType) || AttrType.TEXT,
                options: (attr.options || []).map((o) => ({
                    value: o.value,
                    label: o.label || o.value,
                })),
                parent: '',
                parentValue: '',
                parentAttr: cls.label || cls.name,
                key: attr.name,
                value: attr.type === AttrType.MULTI_SELECTION ? [] : '',
                // @ts-ignore demo scope
                scope: attr.scope || 'frame',
            }));
            const defaultGeometry = asGeometry(cls.defaultGeometry);
            const allowedGeometries = (cls.allowedGeometries || [defaultGeometry])
                .map(asGeometry)
                .filter((v, i, arr) => arr.indexOf(v) === i);
            return {
                id: classId,
                name: cls.name,
                label: cls.label || cls.name,
                color: cls.color || '#ff0000',
                attrs,
                type: '',
                group: cls.group,
                groupLabel: cls.groupLabel || cls.group || '未分组',
                needYaw: cls.needYaw !== false,
                defaultGeometry,
                allowedGeometries,
            } as IClassType;
        });
        return { classTypes, aliases };
    }

    async loadFrameConfig(data: IFrame): Promise<IDataResource> {
        const frameMeta = this.manifest?.frames.find((f) => f.id === data.id);
        const pointsUrl = frameMeta?.pcd || (data as any).pointsUrl || '';

        if (frameMeta?.cameraConfig && frameMeta.images?.length) {
            try {
                const info = await loadTrialViewConfig(frameMeta as any);
                return {
                    pointsUrl: info.pointsUrl || pointsUrl,
                    pointsData: {},
                    viewConfig: info.config,
                    time: 0,
                    name: frameMeta.name || data.id,
                };
            } catch (e) {
                console.warn('trial camera load failed, falling back to PCD-only', e);
            }
        }

        return {
            pointsUrl,
            pointsData: {},
            viewConfig: [],
            time: 0,
            name: frameMeta?.name || data.id,
        };
    }

    async getFrameClassification(
        frame: IFrame | IFrame[],
    ): Promise<Record<string, Record<string, string>>> {
        const frames = Array.isArray(frame) ? frame : [frame];
        const map: Record<string, Record<string, string>> = {};
        frames.forEach((f) => {
            map[f.id] = this.annotations.classificationMap[f.id] || {};
        });
        return map;
    }

    /** 保存样本级全局标签值到当前样本的每一帧，沿用既有标注快照。 */
    setFrameClassification(frames: IFrame[], values: Record<string, string | number>) {
        frames.forEach((frame) => {
            this.annotations.classificationMap[frame.id] = {
                ...this.annotations.classificationMap[frame.id],
                ...values,
            };
            frame.needSave = true;
        });
    }

    async createAnnotation(_data: {
        type: 'object' | 'position';
        data: any;
        tags: any[];
        msg: string;
    }) {
        return { id: `anno-${Date.now()}` };
    }

    async getFrameObject(frame: IFrame | IFrame[]): Promise<{
        objectsMap: Record<string, IObject[]>;
        classificationMap: Record<string, any>;
        queryTime: string;
    }> {
        const frames = Array.isArray(frame) ? frame : [frame];
        const objectsMap: Record<string, IObject[]> = {};
        const classificationMap: Record<string, any> = {};
        frames.forEach((f) => {
            objectsMap[f.id] = JSON.parse(
                JSON.stringify(this.annotations.objectsMap[f.id] || []),
            ) as IObject[];
            classificationMap[f.id] = this.annotations.classificationMap[f.id] || {};
        });
        return {
            objectsMap,
            classificationMap,
            queryTime: new Date().toISOString(),
        };
    }

    syncAnnotationsFromEditor() {
        const frames = this.editor.state.frames;
        const objectsMap: Record<string, IObject[]> = {};
        const frameFlags: Record<string, { isKeyframe?: boolean }> = {};
        frames.forEach((f) => {
            const annotates = this.editor.dataManager.getFrameObject(f.id) || [];
            objectsMap[f.id] = utils.convertAnnotate2Object(annotates, this.editor);
            frameFlags[f.id] = { isKeyframe: !!f.isKeyframe };
        });
        this.annotations.objectsMap = objectsMap;
        this.annotations.frameFlags = frameFlags;
        return this.annotations;
    }

    setFrameFlags(flags: Record<string, { isKeyframe?: boolean }>) {
        this.annotations.frameFlags = flags || {};
    }

    getAnnotationsSnapshot() {
        return JSON.parse(JSON.stringify(this.annotations));
    }
}
