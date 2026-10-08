import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const classesPath = path.resolve(__dirname, '../../public/demo/classes.json');

const expectedClasses = [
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

test('generated class catalog exposes exactly the current 26 labels in table order', () => {
    const payload = JSON.parse(fs.readFileSync(classesPath, 'utf8'));
    const visibleClasses = payload.classes.filter((item) => !item.aliasOf);

    assert.equal(payload.classCount, 26);
    assert.deepEqual(
        visibleClasses.map((item) => [item.id, item.label]),
        expectedClasses,
    );
    visibleClasses.forEach((item) => {
        assert.equal(item.name, item.id);
        assert.equal(item.defaultGeometry, 'cuboid');
        assert.deepEqual(item.allowedGeometries, ['cuboid']);
    });
});

test('legacy demo ids remain hidden aliases of the new catalog', () => {
    const payload = JSON.parse(fs.readFileSync(classesPath, 'utf8'));
    const aliases = new Map(
        payload.classes.filter((item) => item.aliasOf).map((item) => [item.id, item.aliasOf]),
    );

    assert.equal(aliases.get('cls-car'), 'REGULAR_VEHICLE');
    assert.equal(aliases.get('cls-ped'), 'PEDESTRIAN');
    assert.equal(aliases.get('cls-truck'), 'TRUCK');
    assert.equal(aliases.get('cls-bus'), 'BUS');
    assert.equal(aliases.get('cls-cone'), 'CONSTRUCTION_CONE');
    assert.equal(aliases.get('cls-cyclist'), 'BICYCLE');
});
