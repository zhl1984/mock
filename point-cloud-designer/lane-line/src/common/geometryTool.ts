import Editor from './Editor';
import type { IGeometryKind, IClassType } from 'pc-editor';

const TOOL_BY_KIND: Record<IGeometryKind, string> = {
    cuboid: 'create3DStandardBox',
    cylinder: 'create3DCylinder',
    cone: 'create3DCone',
    prism: 'create3DPrism',
};

const CREATE_ACTIONS = [
    'create2DBox',
    'create2DRect',
    'createObjectWith3',
    'pickObject',
];

export function geometryKindToToolAction(kind: IGeometryKind) {
    return TOOL_BY_KIND[kind] || TOOL_BY_KIND.cuboid;
}

/** Advisory set from class config; UI no longer filters tools by this. */
export function getAllowedGeometries(classConfig?: IClassType | null): IGeometryKind[] {
    if (!classConfig?.allowedGeometries?.length) {
        return ['cuboid', 'cylinder', 'cone', 'prism'];
    }
    return classConfig.allowedGeometries;
}

export function isGeometryAllowed(
    _editor: Editor,
    _kind: IGeometryKind,
): boolean {
    // Demo: any geometry tool may be selected regardless of label allowed set.
    return true;
}

/** Select label → activate its default geometry tool and enter create mode. */
export function activateGeometryForClass(
    editor: Editor,
    classId?: string,
    opts?: { startCreate?: boolean },
) {
    const id = classId || editor.state.currentClass;
    const classConfig = id ? editor.getClassType(id) : null;
    let kind = (classConfig?.defaultGeometry ||
        editor.state.config.geometryMethod ||
        'cuboid') as IGeometryKind;
    editor.state.config.geometryMethod = kind;
    editor.state.config.boxMethod = 'STANDARD';

    const startCreate = opts?.startCreate !== false;
    if (
        startCreate &&
        !editor.state.config.showSingleImgView &&
        editor.state.modeConfig?.actions?.['createObjectWith3']
    ) {
        const current = editor.actionManager.currentAction;
        if (current && CREATE_ACTIONS.includes(current.name) && current.name !== 'createObjectWith3') {
            editor.actionManager.stopCurrentAction();
        }
        if (current?.name !== 'createObjectWith3') {
            editor.actionManager.execute('createObjectWith3');
        }
    }
    return kind;
}

/** Manually switch geometry tool — always allowed for demo. */
export function setGeometryMethod(editor: Editor, kind: IGeometryKind) {
    editor.state.config.geometryMethod = kind;
    editor.state.config.boxMethod = 'STANDARD';
    return true;
}
