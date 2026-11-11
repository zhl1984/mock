import { IHotkeyConfig } from 'pc-editor';
import { IBsActionName } from './action';

const hotkeyConfig: IHotkeyConfig<IBsActionName>[] = [
    // flow
    { key: 'ctrl+s', action: 'flowSave' },
    { key: 'ctrl+c', action: 'copyObject' },
    { key: 'ctrl+v', action: 'pasteObject' },
];

export default hotkeyConfig;
