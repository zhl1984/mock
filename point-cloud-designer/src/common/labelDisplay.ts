import { reactive } from 'vue';
import type { Editor, IUserData } from 'pc-editor';
import type { AnnotateObject } from 'pc-render';
import * as propertyLocale from '../components/EditClass/lang';

export type CommonLabelField = 'label' | 'objectName' | 'trackId';
export type CustomLabelField = 'customProperty1' | 'customProperty2' | 'customProperty3';
export type LabelField = CommonLabelField | CustomLabelField;
export const COMMON_LABEL_FIELDS: CommonLabelField[] = ['label', 'objectName', 'trackId'];
export const CUSTOM_LABEL_FIELDS: CustomLabelField[] = [
    'customProperty1',
    'customProperty2',
    'customProperty3',
];
export interface LabelDisplaySettings {
    showAttributeNames: boolean;
    commonFields: CommonLabelField[];
    classFields: Record<string, CustomLabelField[]>;
}

const settingsByEditor = new WeakMap<Editor, LabelDisplaySettings>();

/** Display preferences belong to the workspace session and never to saved object attributes. */
export function getLabelDisplaySettings(editor: Editor): LabelDisplaySettings {
    let settings = settingsByEditor.get(editor);
    if (!settings) {
        settings = reactive<LabelDisplaySettings>({
            showAttributeNames: false,
            commonFields: ['objectName'],
            classFields: {},
        });
        settingsByEditor.set(editor, settings);
    }
    return settings;
}

/** Clone every class independently so switching tabs and cancelling never mutates live settings. */
export function cloneLabelDisplaySettings(settings: LabelDisplaySettings): LabelDisplaySettings {
    return {
        showAttributeNames: settings.showAttributeNames,
        commonFields: [...settings.commonFields],
        classFields: Object.fromEntries(
            Object.entries(settings.classFields).map(([key, fields]) => [key, [...fields]]),
        ),
    };
}

/** Use the same names as the existing object property form. */
export function getLabelFieldName(editor: Editor, field: LabelField): string {
    const t = editor.bindLocale(propertyLocale);
    switch (field) {
        case 'label':
            return editor.state.lang === 'en' ? 'Label Type' : '标签类型';
        case 'objectName':
            return t('property-object-name');
        case 'trackId':
            return t('property-track-id');
        case 'customProperty1':
            return t('property-custom-1');
        case 'customProperty2':
            return t('property-custom-2');
        case 'customProperty3':
            return t('property-custom-3');
    }
}

/** Resolve the prototype enum values to the text users see in the property radio/checkbox fields. */
function formatAttribute(editor: Editor, value: unknown, enumerate: boolean): string {
    const t = editor.bindLocale(propertyLocale);
    const options: Record<string, string> = {
        option1: t('property-option-1'),
        option2: t('property-option-2'),
        option3: t('property-option-3'),
    };
    const text = (item: unknown): string => {
        if (typeof item !== 'string' && typeof item !== 'number' && typeof item !== 'boolean')
            return '';
        const raw = String(item).trim();
        return enumerate ? (options[raw] ?? raw) : raw;
    };
    return (Array.isArray(value) ? value.map(text).filter(Boolean).join('、') : text(value)) || '-';
}

/** Shared main-view/photo formatter; empty field selections intentionally hide all object text. */
export function formatObjectLabel(editor: Editor, object: AnnotateObject): string {
    const settings = getLabelDisplaySettings(editor);
    const data: IUserData = editor.getObjectUserData(object);
    const classType = editor.getClassType(data);
    const classKey = classType?.id || data.classId || data.classType || '';
    const classLabel = classType?.label || classType?.name || data.classType || '-';
    const fields: LabelField[] = [
        ...settings.commonFields.filter(
            (field) => field !== 'trackId' || (editor.state.isSeriesFrame && editor.state.config.showTimeline),
        ),
        ...(settings.classFields[classKey] ?? []),
    ];
    return fields
        .map((field) => {
            const value =
                field === 'label'
                    ? classLabel
                    : field === 'objectName'
                      ? data.trackName
                      : field === 'trackId'
                        ? data.trackId
                        : data.attrs?.[field];
            const text = formatAttribute(
                editor,
                value,
                field === 'customProperty2' || field === 'customProperty3',
            );
            return settings.showAttributeNames
                ? `${getLabelFieldName(editor, field)}：${text}`
                : text;
        })
        .join('-');
}
