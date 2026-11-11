import * as THREE from 'three';
import { OPType, StatusType, SourceType } from 'pc-editor';
import type Editor from './Editor';
import type { PointCloudAiDetection } from '../../../src/api/point-cloud-ai';

/** 允许打开配置时退出绘制；推理落地时仅接受当前帧已加载的空闲标注模式。 */
export function canPreannotate(editor: Editor, allowDrawing = false): boolean {
    const { state, bsState } = editor;
    return (
        state.modeConfig.op === OPType.EXECUTE &&
        (state.status === StatusType.Default ||
            (allowDrawing && state.status === StatusType.Create)) &&
        state.frames[state.frameIndex]?.loadState === 'complete' &&
        !bsState.saving &&
        !bsState.submitting &&
        !state.config.showSingleImgView
    );
}

/** 一次推理原子追加到当前帧，独立轨迹及AI来源随现有撤销、保存流程处理。 */
export function appendPreannotations(
    editor: Editor,
    detections: PointCloudAiDetection[],
    modelId: string,
): number {
    if (!canPreannotate(editor)) return 0;
    const sourceId = `single-frame-ai:${modelId}`;
    const boxes = detections.flatMap((detection) => {
        const label = editor.getClassType(detection.classId);
        if (!label) return [];
        const box = editor.createAnnotate3D(
            new THREE.Vector3().fromArray(detection.position),
            new THREE.Vector3().fromArray(detection.size),
            new THREE.Euler(0, 0, detection.yaw),
            {
                classId: label.id,
                classType: label.name,
                attrs: {},
                sourceId,
                sourceType: SourceType.MODEL,
                confidence: detection.confidence,
                modelRun: modelId,
                modelClass: label.name,
            },
        );
        box.userData.annotateSource = 'model';
        box.color.set(label.color);
        return [box];
    });
    if (!boxes.length) return 0;
    if (!editor.state.sources.some((source) => source.sourceId === sourceId)) {
        editor.state.sources.push({ sourceId, sourceType: SourceType.MODEL, name: modelId });
    }
    editor.cmdManager.withGroup(() => {
        if (editor.state.isSeriesFrame) {
            editor.cmdManager.execute(
                'add-track',
                boxes.map((box) => ({
                    trackId: box.userData.trackId,
                    trackName: box.userData.trackName,
                    classId: box.userData.classId,
                    classType: box.userData.classType,
                })),
            );
        }
        editor.cmdManager.execute('add-object', boxes);
    });
    editor.pc.render();
    return boxes.length;
}
