/**
 * Generate the current 26-label demo catalog.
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
    ['ARTICULATED_BUS', '铰接式公交车'],
    ['BICYCLE', '自行车'],
    ['BICYCLIST', '骑自行车的人'],
    ['BOLLARD', '隔离柱/路桩'],
    ['BOX_TRUCK', '厢式货车'],
    ['BUS', '公交车'],
    ['CONSTRUCTION_BARREL', '施工防撞桶'],
    ['CONSTRUCTION_CONE', '施工锥桶'],
    ['DOG', '狗'],
    ['LARGE_VEHICLE', '大型车辆'],
    ['MESSAGE_BOARD_TRAILER', '可变信息板拖车'],
    ['MOBILE_PEDESTRIAN_CROSSING_SIGN', '移动式行人过街标志'],
    ['MOTORCYCLE', '摩托车'],
    ['MOTORCYCLIST', '骑摩托车的人'],
    ['PEDESTRIAN', '行人'],
    ['REGULAR_VEHICLE', '普通车辆'],
    ['SCHOOL_BUS', '校车'],
    ['SIGN', '标志牌'],
    ['STOP_SIGN', '停止标志牌'],
    ['STROLLER', '婴儿车'],
    ['TRUCK', '卡车'],
    ['TRUCK_CAB', '卡车驾驶室/牵引车头'],
    ['VEHICULAR_TRAILER', '车辆拖车'],
    ['WHEELCHAIR', '轮椅'],
    ['WHEELED_DEVICE', '轮式设备'],
    ['WHEELED_RIDER', '其他轮式设备骑行者'],
];

const COLORS = [
    '#3aa7ff', '#7ed321', '#50e3c2', '#f5a623', '#ff6b6b', '#4a90e2',
    '#e67e22', '#e74c3c', '#b8e986', '#6c63ff', '#f8e71c', '#1abc9c',
    '#bd10e0', '#9013fe', '#2ecc71', '#3498db', '#00c2a8', '#95a5a6',
    '#d0021b', '#e85d75', '#8b572a', '#ff9f1a', '#417505', '#9b59b6',
    '#4a7c8c', '#c05c7e',
];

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
    ['cls-trailer', 'VEHICULAR_TRAILER'],
    ['cls-barrier', 'BOLLARD'],
];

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
    version: 'current-26-v1',
    description: '本期26个点云标注标签',
    groupCount: 1,
    classCount: LABELS.length,
    classes,
};

fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
console.log(`Wrote ${payload.classCount} classes (+aliases) -> ${outPath}`);
