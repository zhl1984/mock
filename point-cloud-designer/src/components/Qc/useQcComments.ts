import { computed, ref } from 'vue';
import { useInjectEditor } from '../../state';
import MockBusinessManager from '../../common/MockBusinessManager';
import {
    addQcComment,
    formatQcNatureLabel,
    formatQcTargetLabel,
    formatQcTime,
    hasQcComments,
    IQcComment,
    IQcCommentTarget,
    loadQcComments,
    resolveQcCommentNature,
    type QcCommentNature,
} from '../../common/qcComments';
import { getActiveClipId, getActiveDatasetKey } from '../../common/demoStore';
import { isQcWorkbench } from '../../common/workbenchMode';

const stamp = ref(0);

export function bumpQcComments() {
    stamp.value += 1;
}

export default function useQcComments() {
    const editor = useInjectEditor();
    const { bsState } = editor;

    // Mode / ids come from bsState — do not depend on stamp (avoids refresh ↔ watch loops).
    const isQcMode = computed(
        () => !!(bsState as any).qcMode || isQcWorkbench(bsState.query || {}),
    );

    const datasetKey = computed(() =>
        String((bsState as any).demoDataset || getActiveDatasetKey() || 'trial'),
    );

    const clipId = computed(() => {
        const bm = editor.businessManager as MockBusinessManager;
        return String(
            (bsState as any).demoClipId ||
                bm?.currentClip?.id ||
                getActiveClipId() ||
                '',
        );
    });

    // Only comment lists need stamp so localStorage writes refresh the UI.
    const comments = computed(() => {
        stamp.value;
        return loadQcComments(datasetKey.value, clipId.value);
    });

    const hasComments = computed(() => {
        stamp.value;
        return hasQcComments(datasetKey.value, clipId.value);
    });

    function refresh() {
        bumpQcComments();
    }

    function submitComment(
        target: IQcCommentTarget,
        content: string,
        nature?: QcCommentNature,
    ): IQcComment | null {
        const text = content.trim();
        if (!text) return null;
        const clip = target.clipId || clipId.value;
        if (!clip) return null;
        const comment = addQcComment(
            { ...target, clipId: clip } as IQcCommentTarget,
            text,
            {
                dataset: datasetKey.value,
                nature: resolveQcCommentNature(nature),
            },
        );
        bumpQcComments();
        return comment;
    }

    return {
        isQcMode,
        datasetKey,
        clipId,
        comments,
        hasComments,
        refresh,
        submitComment,
        formatQcTargetLabel,
        formatQcTime,
        formatQcNatureLabel,
        resolveQcCommentNature,
    };
}
