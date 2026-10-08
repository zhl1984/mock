import { chromium } from 'playwright';

// Smoke asserts against the generated tiny 6-frame demo (not the trial fusion set).
const url = process.env.DEMO_URL || 'http://127.0.0.1:3200/?dataset=tiny';
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(3500);

const boot = await page.evaluate(() => {
    const editor = window.editor;
    if (!editor) return { ok: false, reason: 'window.editor missing' };
    const groups = new Set(
        (editor.state.classTypes || []).map((c) => c.groupLabel || c.group).filter(Boolean),
    );
    const chineseLabels = (editor.state.classTypes || []).filter(
        (c) => c.label && /[\u4e00-\u9fff]/.test(c.label),
    ).length;
    const aliasTarget = editor.getClassType('cls-car')?.id || '';
    const instanceList = window.testState?.list || [];
    const namedGroups = instanceList.filter(
        (g) => g.name && g.name !== '结果' && /[\u4e00-\u9fff]/.test(g.name),
    ).length;
    const bm = editor.businessManager;
    return {
        ok: true,
        demoMode: !!(editor.bsState && editor.bsState.demoMode),
        frames: editor.state.frames?.length || 0,
        isSeriesFrame: !!editor.state.isSeriesFrame,
        frameIndex: editor.state.frameIndex,
        classTypes: editor.state.classTypes?.length || 0,
        groupCount: groups.size,
        chineseLabels,
        objects: (editor.dataManager.getFrameObject(editor.state.frames?.[0]?.id) || []).length,
        recordId: editor.bsState?.recordId,
        uiCreate3dBox: !!editor.state.modeConfig?.ui?.create3dBox,
        aliasTarget,
        instanceGroups: instanceList.length,
        namedGroups,
        clipCount: bm?.clips?.length || 0,
        clipIndex: bm?.clipIndex ?? 0,
        clipId: bm?.currentClip?.id || '',
    };
});

const afterFrame = await page.evaluate(async () => {
    const editor = window.editor;
    await editor.loadFrame(2, false);
    const frame = editor.getCurrentFrame();
    const objects = editor.dataManager.getFrameObject(frame.id) || [];
    return {
        frameIndex: editor.state.frameIndex,
        objectCount: objects.length,
        trackIds: objects.map((o) => o.userData.trackId).filter(Boolean),
    };
});

const afterSave = await page.evaluate(async () => {
    const editor = window.editor;
    editor.state.frames[0].needSave = true;
    const ok = await editor.saveObject([editor.state.frames[0]], true);
    const raw = localStorage.getItem('car-demo-annotations-v1');
    return { ok, hasLocal: !!raw, localLen: raw ? raw.length : 0 };
});

const afterInterp = await page.evaluate(async () => {
    const { interpolateKeyframes } = await import('/src/common/interpolate.ts');
    const n = interpolateKeyframes(window.editor, 'track-car-a');
    const f4 = window.editor.dataManager.getFrameObject('frame-04') || [];
    const interpolated = f4.filter((o) => o.userData.annotateSource === 'interpolated');
    return { created: n, interpolatedOnFrame4: interpolated.length };
});

const afterStack = await page.evaluate(async () => {
    const { setStackMode } = await import('/src/common/stackFrames.ts');
    const result = await setStackMode(window.editor, true);
    const children = window.editor.pc.groupPoints.children.length;
    const stackPts = window.editor.pc.groupPoints.children.filter(
        (c) => c.userData?.demoStack,
    ).length;
    const traj = window.editor.pc.scene.children.filter(
        (c) => c.userData?.demoStackTraj || c.name === '__demo_stack_traj__',
    ).length;
    const roi = window.editor.pc.scene.children.filter(
        (c) => c.userData?.demoRoi || c.name === '__demo_roi_fence__',
    ).length;
    const keyframed = window.editor.state.frames.filter((f) => f.isKeyframe).length;
    return {
        stackChildren: children,
        stackPts,
        traj,
        roi,
        keyframed,
        added: typeof result === 'number' ? result : result?.pointStacks ?? result?.added ?? 0,
        trajectories: result?.trajectories ?? 0,
    };
});

const afterGeom = await page.evaluate(async () => {
    const editor = window.editor;
    const regularVehicle = editor.getClassType('REGULAR_VEHICLE');
    if (regularVehicle) {
        editor.state.currentClass = regularVehicle.id;
        const { activateGeometryForClass } = await import('/src/common/geometryTool.ts');
        const kind = activateGeometryForClass(editor, regularVehicle.id);
        return {
            label: regularVehicle.label,
            geometryMethod: editor.state.config.geometryMethod,
            kind,
            chinese: /[\u4e00-\u9fff]/.test(regularVehicle.label || ''),
        };
    }
    return { label: null };
});

const result = {
    url,
    boot,
    afterFrame,
    afterSave,
    afterInterp,
    afterStack,
    afterGeom,
    errors: errors.slice(0, 30),
};
console.log(JSON.stringify(result, null, 2));
await browser.close();

const failed =
    !boot.ok ||
    boot.frames < 2 ||
    boot.clipCount < 2 ||
    boot.classTypes !== 26 ||
    boot.groupCount !== 1 ||
    boot.chineseLabels !== 26 ||
    !boot.uiCreate3dBox ||
    boot.aliasTarget !== 'REGULAR_VEHICLE' ||
    boot.namedGroups < 1 ||
    afterFrame.frameIndex !== 2 ||
    !afterSave.ok ||
    !afterSave.hasLocal ||
    afterInterp.created < 1 ||
    afterStack.stackChildren < 2 ||
    (afterStack.stackPts < 1 && afterStack.traj < 1) ||
    afterStack.keyframed < 1 ||
    afterStack.roi < 1 ||
    afterGeom.geometryMethod !== 'cuboid' ||
    afterGeom.kind !== 'cuboid' ||
    errors.some((e) => /Failed to fetch|is not a function|Cannot read/i.test(e));

process.exit(failed ? 1 : 0);
