import { IModeConfig, OPType } from 'pc-editor';
import { BsUIType, IBsUIType, executeUI, qcUI } from './ui';
import { IBsActionName, executeActions, viewActions, qcActions } from './action';

function toMap<T extends string>(arr: T[]) {
    let map = {} as Record<T, boolean>;
    arr.forEach((e) => (map[e] = true));
    return map;
}

// execute mode
const execute: IModeConfig<IBsUIType, IBsActionName> = {
    name: 'execute',
    op: OPType.EXECUTE,
    ui: toMap([...executeUI]),
    actions: toMap<IBsActionName>([...executeActions]),
};

// view mode
const view: IModeConfig<IBsUIType, IBsActionName> = {
    name: 'view',
    op: OPType.VIEW,
    ui: toMap([BsUIType.setting, BsUIType.info]),
    actions: toMap<IBsActionName>([...viewActions]),
};

/** QC workbench: same shell as annotate, but OPType.VIEW + no create/edit actions. */
const qc: IModeConfig<IBsUIType, IBsActionName> = {
    name: 'qc',
    op: OPType.VIEW,
    ui: toMap([...qcUI]),
    actions: toMap<IBsActionName>([...qcActions]),
};

let modes = {
    execute,
    view,
    qc,
    submitted: { ...qc, name: 'submitted' },
};

export type IModeType = keyof typeof modes;
export const ModeKeys = Object.keys(modes).filter((e) => e !== 'all') as IModeType[];

Object.keys(modes).forEach((name) => {
    let mode = modes[name as IModeType];
    mode.name = name;
});

// @ts-ignore
window.modes = modes;
export default modes;
