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

    it('uses the 16-frame trial sequence for the primary clip', () => {
        const manifest = buildTrialManifest();

        expect(manifest.frames).toHaveLength(16);
        expect(manifest.clips).toHaveLength(3);
        expect(manifest.clips?.[0].frames).toHaveLength(16);
        expect(manifest.clips?.[0].frames[15]).toMatchObject({
            id: 'trial-15',
            name: '15',
            timestamp: 15,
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

        vi.stubGlobal('fetch', fetchMock as any);

        const { objectsMap } = await loadTrialAnnotations();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith('/trial/result/00.json');
        expect(objectsMap['trial-00']).toHaveLength(1);
        expect(objectsMap['trial-15']).toHaveLength(1);
        expect(objectsMap['trial-00'][0]).toMatchObject({
            classId: 'REGULAR_VEHICLE',
            classType: 'REGULAR_VEHICLE',
        });
        expect(objectsMap['trial-00'][0].trackId).toBe(objectsMap['trial-15'][0].trackId);
        expect(objectsMap['trial-15'][0].center3D).not.toEqual(objectsMap['trial-00'][0].center3D);
    });
});
