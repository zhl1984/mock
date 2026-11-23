import { defineAction, type Editor } from 'pc-editor';
import { getObjectClipboard } from '../common/objectClipboard';

export const copyObject = defineAction({
    name: 'copyObject',
    valid: (editor: Editor) => getObjectClipboard(editor).canEdit(),
    /** Copy is a snapshot-only action; it never adds an undo entry. */
    execute: (editor: Editor) => getObjectClipboard(editor).copy(),
});

export const pasteObject = defineAction({
    name: 'pasteObject',
    valid: (editor: Editor) => getObjectClipboard(editor).canPaste(),
    /** Hold the action until placement or cancellation; frame loading and Esc use the same cleanup. */
    execute: (editor: Editor) => getObjectClipboard(editor).paste(),
    end: (editor: Editor) => getObjectClipboard(editor).cancel(),
});
