/**
 * Generate the eight-label point-cloud demo catalog in display order.
 * Run: node scripts/generate-classes.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../public/demo/classes.json');

const COMMON_ATTRS = [
    {
        id: 'occlusion',
        name: 'occlusion',
        label: '遮挡程度',
        type: 'RADIO',
        required: true,
        scope: 'frame',
        options: [
            { value: 'none', label: '无遮挡' },
            { value: 'partial', label: '部分遮挡(≤50%)' },
            { value: 'heavy', label: '严重遮挡(>50%)' },
            { value: 'invisible', label: '几乎不可见' },
        ],
    },
    {
        id: 'truncation',
        name: 'truncation',
        label: '截断',
        type: 'RADIO',
        required: true,
        scope: 'frame',
        options: [
            { value: 'none', label: '无' },
            { value: 'pcd', label: '出点云边界' },
            { value: 'image', label: '出图像边界' },
        ],
    },
    {
        id: 'motion_status',
        name: 'motion_status',
        label: '运动状态',
        type: 'RADIO',
        required: true,
        scope: 'frame',
        options: [
            { value: 'static', label: '静止' },
            { value: 'moving', label: '运动' },
            { value: 'stopped', label: '停止(临时驻车)' },
        ],
    },
    {
        id: 'point_count_level',
        name: 'point_count_level',
        label: '框内点数等级',
        type: 'RADIO',
        required: false,
        scope: 'frame',
        options: [
            { value: 'ge50', label: '≥50' },
            { value: '10_49', label: '10–49' },
            { value: 'lt10', label: '<10' },
            { value: 'none', label: '无点(仅凭图像)' },
        ],
    },
    {
        id: 'doubtful',
        name: 'doubtful',
        label: '存疑标记',
        type: 'RADIO',
        required: false,
        scope: 'frame',
        options: [
            { value: 'no', label: '否' },
            { value: 'yes', label: '是' },
        ],
    },
];

const LABELS = [
    ['REGULAR_VEHICLE', '小轿车'],
    ['TRUCK', '卡车'],
    ['CONSTRUCTION_VEHICLE', '工程车'],
    ['BUS', '公交车'],
    ['MOTORCYCLE', '摩托车'],
    ['BICYCLE', '自行车'],
    ['PEDESTRIAN', '行人'],
    ['CONSTRUCTION_CONE', '锥桶'],
];

// Keep class colors consistent with the eight-label reference panel.
const COLORS = [
    '#ff3333', '#ff8800', '#ffcc00', '#aacc00',
    '#55aa00', '#00cccc', '#3399ff', '#9966cc',
];

// Retain the existing box geometry and common attributes for every selectable class.
const classes = LABELS.map(([code, label], index) => ({
    id: code,
    name: code,
    label,
    group: 'current_period',
    groupLabel: '本期标签',
    color: COLORS[index],
    needYaw: true,
    defaultGeometry: 'cuboid',
    allowedGeometries: ['cuboid'],
    attrs: COMMON_ATTRS,
}));

const legacyAliases = [
    ['cls-car', 'REGULAR_VEHICLE'],
    ['cls-ped', 'PEDESTRIAN'],
    ['cls-truck', 'TRUCK'],
    ['cls-bus', 'BUS'],
    ['cls-cone', 'CONSTRUCTION_CONE'],
    ['cls-cyclist', 'BICYCLE'],
];

// Legacy identifiers resolve existing sample annotations without adding visible categories.
legacyAliases.forEach(([aliasId, targetId]) => {
    const target = classes.find((item) => item.id === targetId);
    if (target) {
        classes.push({
            ...target,
            id: aliasId,
            name: `${target.name}_ALIAS`,
            aliasOf: target.id,
        });
    }
});

const payload = {
    version: 'current-8-v1',
    description: '点云标注八类标签',
    groupCount: 1,
    classCount: LABELS.length,
    classes,
};

fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
console.log(`Wrote ${payload.classCount} classes (+aliases) -> ${outPath}`);
