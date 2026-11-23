/** Inline SVG icons for geometry tools (iconfont has no cylinder/cone/prism glyphs). */
export const GEO_ICON = {
    selection: 'tool-geo tool-geo-selection',
    lineSegment: 'tool-geo tool-geo-line-segment',
    curve: 'tool-geo tool-geo-curve',
    cuboid: 'tool-geo tool-geo-cuboid',
    cylinder: 'tool-geo tool-geo-cylinder',
    cone: 'tool-geo tool-geo-cone',
    prism: 'tool-geo tool-geo-prism',
} as const;

export type GeoIconKind = keyof typeof GEO_ICON;

export function isGeoIconClass(icon: string) {
    return icon.startsWith('tool-geo');
}

export const GEO_SVG: Record<string, string> = {
    'tool-geo tool-geo-selection':
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 3l14 10-7 1-3 7-4-18z"/></svg>',
    [GEO_ICON.lineSegment]:
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6.4 17.6 17.6 6.4"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/></svg>',
    [GEO_ICON.curve]:
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 17C5 7 19 17 19 7"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/></svg>',
    'tool-geo tool-geo-cuboid':
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 8.5 12 4l8 4.5v9L12 22l-8-4.5v-9z"/><path d="M4 8.5 12 13l8-4.5M12 13v9"/></svg>',
    'tool-geo tool-geo-cylinder':
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><ellipse cx="12" cy="6.5" rx="7" ry="2.8"/><path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11"/><path d="M5 17.5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/></svg>',
    'tool-geo tool-geo-cone':
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><ellipse cx="12" cy="18.5" rx="7" ry="2.5"/><path d="M5 18.5 12 4l7 14.5"/><path d="M8.2 12h7.6"/></svg>',
    'tool-geo tool-geo-prism':
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5z"/><path d="M12 3.5v17M4 8l8 4.5L20 8"/></svg>',
};
