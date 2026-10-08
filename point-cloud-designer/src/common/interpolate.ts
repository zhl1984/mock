import { Box } from 'pc-render';
import Editor from './Editor';
import { reinterpolateTrack } from './objectKeyframes';

export function interpolateKeyframes(editor: Editor, trackId?: string) {
    if (trackId) {
        return reinterpolateTrack(editor, trackId);
    }
    const selection = editor.pc.selection.filter((o) => o instanceof Box) as Box[];
    if (selection.length) {
        let total = 0;
        const ids = new Set<string>();
        selection.forEach((b) => {
            if (b.userData.trackId) ids.add(b.userData.trackId);
        });
        ids.forEach((id) => {
            total += reinterpolateTrack(editor, id);
        });
        return total;
    }
    return 0;
}
