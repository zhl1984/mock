/**
 * Demo dataset switch:
 * - trial (default): xtreme1-lidar-fusion-trial via /trial/* (multi-clip task)
 * - tiny / demo: generated public/demo PCD clips (multi-clip task; first clip keeps 6 frames)
 *
 * Switch: ?dataset=trial | ?dataset=tiny
 * Optional clip: ?clip=0|1|2 (0-based index within the task)
 * Or env: VITE_DEMO_DATASET=trial|tiny
 */

export type DemoDatasetKey = 'trial' | 'tiny';

export function resolveDemoDataset(query?: Record<string, string>): DemoDatasetKey {
    const fromQuery = (query?.dataset || '').toLowerCase().trim();
    if (fromQuery === 'tiny' || fromQuery === 'demo') return 'tiny';
    if (fromQuery === 'trial') return 'trial';

    const fromEnv = String((import.meta as any).env?.VITE_DEMO_DATASET || '')
        .toLowerCase()
        .trim();
    if (fromEnv === 'tiny' || fromEnv === 'demo') return 'tiny';
    if (fromEnv === 'trial') return 'trial';

    return 'trial';
}
