import { describe, expect, it } from 'vitest';
import type { Editor, IUserData } from 'pc-editor';
import type { AnnotateObject } from 'pc-render';
import { zh } from '../../../src/components/EditClass/lang/zh';
import {
    cloneLabelDisplaySettings,
    formatObjectLabel,
    getLabelDisplaySettings,
} from '../../../src/common/labelDisplay';

function createEditor(): Editor {
    const classes = [
        { id: 'car', name: 'CAR', label: '小轿车' },
        { id: 'person', name: 'PERSON', label: '行人' },
    ];
    return {
        state: { lang: 'zh' },
        bindLocale: () => (key: keyof typeof zh) => zh[key],
        getObjectUserData: (object: AnnotateObject) => object.userData,
        getClassType: (data: IUserData) =>
            classes.find((item) => item.id === data.classId || item.name === data.classType),
    } as unknown as Editor;
}

function object(data: IUserData = {}): AnnotateObject {
    return { userData: { classId: 'car', trackName: '小轿车1', ...data } } as AnnotateObject;
}

describe('3D标签显示偏好', () => {
    it('默认只显示对象名称，每个工作台独立初始化', () => {
        const first = createEditor();
        expect(formatObjectLabel(first, object())).toBe('小轿车1');
        getLabelDisplaySettings(first).commonFields = [];
        expect(formatObjectLabel(first, object())).toBe('');
        expect(formatObjectLabel(createEditor(), object())).toBe('小轿车1');
    });

    it('通用字段影响所有类别，自定义字段按类别独立应用', () => {
        const editor = createEditor();
        const settings = getLabelDisplaySettings(editor);
        settings.commonFields = ['label', 'objectName'];
        settings.classFields.car = ['customProperty1'];
        expect(formatObjectLabel(editor, object({ attrs: { customProperty1: '车牌A' } }))).toBe(
            '小轿车-小轿车1-车牌A',
        );
        expect(
            formatObjectLabel(
                editor,
                object({
                    classId: 'person',
                    trackName: '行人1',
                    attrs: { customProperty1: '不应显示' },
                }),
            ),
        ).toBe('行人-行人1');
    });

    it('显示属性名、单选与多选的用户可见名称，缺失属性显示横线', () => {
        const editor = createEditor();
        const settings = getLabelDisplaySettings(editor);
        settings.commonFields = [];
        settings.showAttributeNames = true;
        settings.classFields.car = ['customProperty1', 'customProperty2', 'customProperty3'];
        expect(
            formatObjectLabel(
                editor,
                object({
                    attrs: { customProperty2: 'option2', customProperty3: ['option1', 'option3'] },
                }),
            ),
        ).toBe('自定义属性1：--自定义属性2：选项2-自定义属性3：选项1、选项3');
    });

    it('草稿深复制，取消前的修改不影响已生效配置', () => {
        const settings = getLabelDisplaySettings(createEditor());
        settings.classFields.car = ['customProperty1'];
        const draft = cloneLabelDisplaySettings(settings);
        draft.commonFields.push('label');
        draft.classFields.car.push('customProperty2');
        draft.showAttributeNames = true;
        expect(settings.commonFields).toEqual(['objectName']);
        expect(settings.classFields.car).toEqual(['customProperty1']);
        expect(settings.showAttributeNames).toBe(false);
    });

    it('属性变更立即反映，切帧保留配置且不改写对象数据', () => {
        const editor = createEditor();
        const settings = getLabelDisplaySettings(editor);
        settings.classFields.car = ['customProperty1'];
        const current = object({ attrs: { customProperty1: '旧值' } });
        expect(formatObjectLabel(editor, current)).toBe('小轿车1-旧值');
        current.userData.attrs.customProperty1 = '新值';
        const original = JSON.stringify(current);
        expect(formatObjectLabel(editor, current)).toBe('小轿车1-新值');
        expect(JSON.stringify(current)).toBe(original);
        expect(formatObjectLabel(editor, object({ attrs: { customProperty1: '下一帧' } }))).toBe(
            '小轿车1-下一帧',
        );
    });
});
