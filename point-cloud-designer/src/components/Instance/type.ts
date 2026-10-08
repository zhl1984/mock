import { AttrType } from 'pc-editor';
import { AnnotateType } from 'pc-render';

export interface IItem {
    id: string;
    key: string;
    name: string;
    isTrackItem: boolean;
    annotateType: '3d' | 'rect' | 'box2d' | '';
    visible: boolean;
    data: IItem[];
    isModel: boolean;
    attrLabel?: string;
    hasAnnotation?: boolean;
    invisible?: boolean;
    active: string[];
}

export interface IClass {
    key: string;
    isModel: boolean;
    classId: string;
    classType: string;
    className: string;
    /** Sort key: group order index (same-category labels stay adjacent) */
    groupOrder: number;
    /** Stable source order from the label catalog */
    classOrder: number;
    /** Group Chinese name — used for sort only, not shown as accordion */
    groupName: string;
    data: IItem[];
    color: string;
    visible: boolean;
}

export interface IState {
    selectMap: Record<string, true>;
    trackId: string;
    classType: string;
    objectN: number;
    /** Flat label list (标签 → 对象), kept in catalog order */
    list: IClass[];
    /** Expanded label panel keys */
    activeClass: string[];
    /** Filter text for label Chinese name / code */
    labelFilter: string;
    showAttr: boolean;
    globalTrackMap: Record<string, IItem>;
    globalClassMap: Record<string, IClass>;
    expandAll: boolean;
}

export interface IAttrItem {
    type: AttrType;
    name: string;
    options: { value: any; label: string }[];
    value: any;
}
