import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import { Event as EditorEvent } from 'pc-editor';
import type Editor from '../../common/Editor';
import { useInjectEditor } from '../../state';
import * as locale from './panelLocale';
export interface PointCloudIssue {
    id: string;
    trackId: string;
    frameIndex: number;
    name: string;
}
/** Validate existing loaded sample objects without synthesizing annotations or errors. */
export function collectPointCloudIssues(editor: Editor): PointCloudIssue[] {
    const issues = new Map<string, PointCloudIssue>();
    editor.state.frames.forEach((frame, frameIndex) => {
        for (const object of editor.dataManager.getFrameObject(frame.id) ?? []) {
            const data = object.userData;
            // Old records without a name retain their identity fallback; explicit blanks need repair.
            if (data.trackName === undefined || String(data.trackName).trim()) continue;
            const trackId = String(data.trackId || object.uuid);
            if (!issues.has(trackId))
                issues.set(trackId, {
                    id: object.uuid,
                    trackId,
                    frameIndex,
                    name:
                        editor.getClassType(data.classType)?.label ||
                        editor.getClassType(data.classType)?.name ||
                        editor.bindLocale(locale)('unnamed'),
                });
        }
    });
    return [...issues.values()];
}
/** Shared submit guard opens validation while preserving the current selection and draft. */
export async function guardPointCloudSubmission(editor: Editor): Promise<boolean> {
    const frames = editor.state.frames;
    try {
        await editor.loadManager.loadAllObjects();
    } catch {
        editor.showMsg('error', editor.bindLocale(locale)('loadError'));
        return false;
    }
    // A completed request from an old sample cannot validate the newly selected one.
    if (
        frames !== editor.state.frames ||
        frames.some((frame) => !editor.dataManager.getFrameObject(frame.id))
    )
        return false;
    if (!collectPointCloudIssues(editor).length) return true;
    window.dispatchEvent(new CustomEvent('pc-open-validation'));
    editor.showMsg('error', editor.bindLocale(locale)('submitError'));
    return false;
}
/** Editor events invalidate the view only; the actual objects remain owned by the data manager. */
export function usePointCloudValidation(openAttributes: () => void) {
    const editor = useInjectEditor();
    const revision = ref(0);
    const keyword = ref('');
    const events = [
        EditorEvent.ANNOTATE_ADD,
        EditorEvent.ANNOTATE_REMOVE,
        EditorEvent.ANNOTATE_CHANGE,
        EditorEvent.ANNOTATE_LOAD,
        EditorEvent.ANNOTATE_SELECT,
    ];
    function refresh(): void {
        revision.value++;
    }
    const issues = computed(() => {
        void revision.value;
        return collectPointCloudIssues(editor);
    });
    const hasSelection = computed(() => {
        void revision.value;
        return editor.pc.selection.length > 0;
    });
    const filteredIssues = computed(() =>
        issues.value.filter(
            (issue) =>
                !keyword.value.trim() ||
                (issue.name + editor.bindLocale(locale)('required'))
                    .toLowerCase()
                    .includes(keyword.value.trim().toLowerCase()),
        ),
    );
    /** A cross-frame issue resolves after frame loading and never selects an object in the wrong frame. */
    async function selectIssue(issue: PointCloudIssue): Promise<void> {
        if (issue.frameIndex !== editor.state.frameIndex) await editor.loadFrame(issue.frameIndex);
        const object = editor.pc
            .getAnnotate3D()
            .find((item) => item.userData.trackId === issue.trackId);
        if (!object) return;
        editor.pc.selectObject([object]);
        editor.viewManager.showClassView(issue.trackId);
        openAttributes();
    }
    onMounted(() => events.forEach((event) => editor.addEventListener(event, refresh)));
    onBeforeUnmount(() => events.forEach((event) => editor.removeEventListener(event, refresh)));
    return { issues, keyword, filteredIssues, selectIssue, hasSelection };
}
