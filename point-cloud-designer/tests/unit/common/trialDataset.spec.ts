import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildTrialManifest, loadTrialAnnotations } from '../../../src/common/trialDataset';

const seedResult = {
    result: {
        objects: [
            {
                modelClass: '',
                isProjection: false,
                trackId: 'aeDZ1amDWfi8pnUk',
                trackName: '1',
                invisibleFlag: false,
                attrs: {},
                points: [],
                size3D: {
                    x: 4.018457393580416,
                    y: 1.9336769759570158,
                    z: 1.7499423295259475,
                },
                frontId: 'D311C6FF-7AED-4271-9611-ED45C0EFC9D4',
                resultStatus: 'True_value',
                pointN: 2047,
                center3D: {
                    x: -6.495298051288213,
                    y: -0.9875404676236188,
                    z: 0.7400177583098412,
                },
                modelRun: '',
                id: '589492BD-8BB0-4C2C-8E3A-D1F6DBF4E9B7',
                modelRunLabel: '',
                rotation3D: {
                    x: 0,
                    y: 0,
                    z: 0.7341610110566134,
                },
                objType: '3d',
                resultType: 'Dynamic',
                classType: '',
            },
        ],
    },
};

describe('trialDataset', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('uses source frames 36-55 with six cameras and isolated draft IDs', () => {
        const manifest = buildTrialManifest();

        expect(manifest.frames).toHaveLength(20);
        expect(manifest.clips).toHaveLength(1);
        expect(manifest.clips?.[0].id).toBe('once-000092-frames36-55');
        expect(manifest.frames[0].timestamp).toBe(1616442526800000);
        expect(manifest.frames[19]).toMatchObject({
            id: 'once-000092-frames36-55-19',
            name: '19',
            timestamp: manifest.frames[0].timestamp + 19 * 1000000,
        });
        manifest.frames.forEach((frame) => {
            expect(frame.images).toHaveLength(6);
            expect(frame.images?.[5]).toBe(`/trial/camera_image_5/${frame.name}.jpg`);
        });
    });

    it('keeps one track available across the full trial sequence', async () => {
        const fetchMock = vi.fn((input: RequestInfo | URL) => {
            const url = String(input);
            if (url.endsWith('/trial/result/00.json')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => seedResult,
                } as Response);
            }

            return Promise.resolve({
                ok: false,
                status: 404,
                json: async () => ({}),
            } as Response);
        });

        vi.stubGlobal('fetch', fetchMock);

        const { objectsMap } = await loadTrialAnnotations();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith('/trial/result/00.json');
        expect(objectsMap['once-000092-frames36-55-00']).toHaveLength(1);
        expect(objectsMap['once-000092-frames36-55-19']).toHaveLength(1);
        expect(objectsMap['once-000092-frames36-55-00'][0]).toMatchObject({
            classId: 'REGULAR_VEHICLE',
            classType: 'REGULAR_VEHICLE',
        });
        expect(objectsMap['once-000092-frames36-55-00'][0].trackId).toBe(
            objectsMap['once-000092-frames36-55-19'][0].trackId,
        );
        expect(objectsMap['once-000092-frames36-55-19'][0].center3D).not.toEqual(
            objectsMap['once-000092-frames36-55-00'][0].center3D,
        );
    });

    it('starts all new frames empty when the source contains no workbench seed annotations', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ ok: true, json: async () => ({ objects: [] }) }),
        );
        const { objectsMap } = await loadTrialAnnotations();
        expect(Object.keys(objectsMap)).toHaveLength(20);
        expect(Object.values(objectsMap).every((objects) => objects.length === 0)).toBe(true);
    });
});
