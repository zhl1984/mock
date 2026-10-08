import { ref, onMounted, onBeforeUnmount } from 'vue';
import { Event } from 'pc-editor';
import { useInjectEditor } from '../state';
import { resolveSelectedTrackId } from '../common/objectKeyframes';

/** 响应式追踪当前选中对象的 trackId（pc.selection 本身不是 Vue 响应式数据）。 */
export function useSelectedTrackId() {
    const editor = useInjectEditor();
    const trackId = ref(resolveSelectedTrackId(editor));

    function refresh() {
        trackId.value = resolveSelectedTrackId(editor);
    }

    onMounted(() => {
        editor.addEventListener(Event.ANNOTATE_SELECT, refresh);
        editor.addEventListener(Event.CURRENT_TRACK_CHANGE, refresh);
        editor.addEventListener(Event.ANNOTATE_CHANGE, refresh);
        refresh();
    });

    onBeforeUnmount(() => {
        editor.removeEventListener(Event.ANNOTATE_SELECT, refresh);
        editor.removeEventListener(Event.CURRENT_TRACK_CHANGE, refresh);
        editor.removeEventListener(Event.ANNOTATE_CHANGE, refresh);
    });

    return trackId;
}
