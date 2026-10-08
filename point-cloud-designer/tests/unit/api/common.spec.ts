import { describe, expect, it, vi } from 'vitest';
import { AttrType } from '../../../src/packages/pc-editor/type';
import { getDataObject, normalizeTaskLabels } from '../../../src/api/common';

const { getMock } = vi.hoisted(() => ({
    getMock: vi.fn(),
}));

vi.mock('../../../src/api/base', () => ({
    get: getMock,
    post: vi.fn(),
    put: vi.fn(),
}));

describe('normalizeTaskLabels', () => {
    it('将任务维度 labels 接口字段转换为编辑器 classType 结构', () => {
        const result = normalizeTaskLabels([
            {
                labelId: 1,
                labelName: 'Car',
                labelColor: '#f39c12',
                labelDesc: '车辆',
                toolType: '3D_BOX',
                attrs: [
                    {
                        id: 'Occlusion',
                        name: 'Occlusion',
                        label: '遮挡',
                        type: AttrType.RADIO,
                        options: [
                            { value: 'Yes', label: '是' },
                            { value: 'No', label: '否' },
                        ],
                    },
                ],
            },
        ]);

        expect(result).toHaveLength(1);
        expect(result[0]).toMatchObject({
            id: '1',
            name: 'Car',
            label: '车辆',
            color: '#f39c12',
        });
        expect(result[0].attrs[0]).toMatchObject({
            id: 'Occlusion',
            name: 'Occlusion',
            label: '遮挡',
            classId: '1',
            type: AttrType.RADIO,
            options: [
                { value: 'Yes', label: '是' },
                { value: 'No', label: '否' },
            ],
        });
    });

    it('保留属性 option 的 value，避免保存 payload 使用中文 label', () => {
        const result = normalizeTaskLabels([
            {
                labelId: 'pedestrian',
                labelName: 'Pedestrian',
                attrs: [
                    {
                        id: 'Confidence',
                        name: 'Confidence',
                        label: '置信度',
                        type: AttrType.MULTI_SELECTION,
                        options: [{ value: 'Low', label: '低' }],
                    },
                ],
            },
        ]);

        const attr = result[0].attrs[0];
        expect(attr.value).toEqual([]);
        expect(attr.options[0]).toEqual({ value: 'Low', label: '低' });
    });
});

describe('getDataObject', () => {
    it('保留正式标注结果中的标注人和创建时间', async () => {
        getMock.mockResolvedValueOnce({
            data: [
                {
                    dataId: 23,
                    classificationValues: [],
                    objects: [
                        {
                            id: 5,
                            classId: 1,
                            sourceId: -1,
                            sourceType: 'DATA_FLOW',
                            createdBy: 9,
                            createdByName: '张三',
                            createdAt: '2026-05-28T08:00:00.000Z',
                            classAttributes: {
                                id: 'front-1',
                                frontId: 'front-1',
                                type: '3D_BOX',
                                contour: {
                                    pointN: 1,
                                    center3D: { x: 0, y: 0, z: 0 },
                                    rotation3D: { x: 0, y: 0, z: 0 },
                                    size3D: { x: 1, y: 1, z: 1 },
                                    viewIndex: 0,
                                },
                                meta: {},
                                classValues: [],
                            },
                        },
                    ],
                },
            ],
        });

        const result = await getDataObject('23');
        expect(result.objectsMap['23'][0]).toMatchObject({
            backId: 5,
            createdBy: 9,
            createdByName: '张三',
            createdAt: '2026-05-28T08:00:00.000Z',
        });
    });
});
