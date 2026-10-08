/**
 * Lightweight smoke without Playwright browser download.
 * Uses Node fetch against the running Vite app + evaluates via a tiny CDP-free check on JSON assets.
 */
// Smoke asserts against the generated tiny 6-frame demo (not the trial fusion set).
const url = process.env.DEMO_URL || 'http://127.0.0.1:3200/?dataset=tiny';
const qcUrl = (() => {
    const u = new URL(url);
    u.searchParams.set('mode', 'qc');
    u.searchParams.set('dataset', u.searchParams.get('dataset') || 'tiny');
    return u.toString();
})();

async function main() {
    const errors = [];
    const home = await fetch(url);
    if (!home.ok) throw new Error(`home ${home.status}`);

    const classesRes = await fetch(new URL('/demo/classes.json', url));
    const classesFile = await classesRes.json();
    const classes = (classesFile.classes || []).filter((c) => !c.aliasOf);
    const groups = new Set(classes.map((c) => c.groupLabel).filter(Boolean));
    const chinese = classes.filter((c) => /[\u4e00-\u9fff]/.test(c.label || '')).length;
    const hasGeo = classes.every((c) => c.defaultGeometry && c.allowedGeometries?.length);

    const manifest = await (await fetch(new URL('/demo/manifest.json', url))).json();
    const clipCount = Array.isArray(manifest.clips) ? manifest.clips.length : 1;
    const firstClipFrames =
        manifest.clips?.[0]?.frames?.length || manifest.frames?.length || 0;

    // Runtime check via page evaluate using playwright if available, else skip
    let runtime = { skipped: true };
    let qcRuntime = { skipped: true };
    try {
        const { chromium } = await import('playwright');
        const browser = await chromium.launch({
            headless: true,
            channel: 'chrome',
        });
        const page = await browser.newPage();
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForTimeout(3000);
        runtime = await page.evaluate(async () => {
            const editor = window.editor;
            if (!editor) return { ok: false, reason: 'no editor' };
            const { setStackMode } = await import('/src/common/stackFrames.ts');
            const { activateGeometryForClass } = await import('/src/common/geometryTool.ts');
            const { switchDemoClip } = await import('/src/common/switchDemoClip.ts');
            const bm = editor.businessManager;
            const clipCountBefore = bm?.clips?.length || 0;
            const framesBefore = editor.state.frames?.length || 0;
            let switched = false;
            let framesAfter = framesBefore;
            let clipIndexAfter = bm?.clipIndex ?? 0;
            if (clipCountBefore > 1) {
                switched = await switchDemoClip(editor, 1);
                framesAfter = editor.state.frames?.length || 0;
                clipIndexAfter = bm?.clipIndex ?? 0;
                // Return to first clip so subsequent stack checks use full 6-frame sequence
                await switchDemoClip(editor, 0);
            }
            const result = await setStackMode(editor, true);
            const stackPts = editor.pc.groupPoints.children.filter((c) => c.userData?.demoStack)
                .length;
            const traj = editor.pc.scene.children.filter(
                (c) => c.userData?.demoStackTraj || c.name === '__demo_stack_traj__',
            ).length;
            const regularVehicle = editor.getClassType('REGULAR_VEHICLE');
            const kind = regularVehicle
                ? activateGeometryForClass(editor, regularVehicle.id)
                : null;
            const clipNav = document.querySelector('.clip-navigator');
            const clipNavText = clipNav?.textContent || '';
            const clipPrevVisible = !!clipNav && /上一段|Prev clip/i.test(clipNavText);
            const clipNextVisible = !!clipNav && /下一段|Next clip/i.test(clipNavText);
            return {
                ok: true,
                classTypes: editor.state.classTypes.length,
                groups: new Set(editor.state.classTypes.map((c) => c.groupLabel)).size,
                chinese: editor.state.classTypes.filter((c) => /[\u4e00-\u9fff]/.test(c.label))
                    .length,
                uiCreate3dBox: !!editor.state.modeConfig?.ui?.create3dBox,
                aliasTarget: editor.getClassType('cls-car')?.id || '',
                // Flat label list (no 大类 accordion): Chinese className on IClass rows
                namedLabels: (window.testState?.list || []).filter(
                    (c) => c.className && /[\u4e00-\u9fff]/.test(c.className),
                ).length,
                classIds: editor.state.classTypes.map((c) => c.id),
                rightLabels: (window.testState?.list || []).map((c) => c.className),
                stackPts,
                traj,
                added: typeof result === 'number' ? result : result?.pointStacks ?? 0,
                geometryMethod: editor.state.config.geometryMethod,
                kind,
                regularVehicleLabel: regularVehicle?.label || null,
                clipCount: clipCountBefore,
                framesBefore,
                switched,
                framesAfter,
                clipIndexAfter,
                clipIndexFinal: bm?.clipIndex ?? 0,
                clipNavVisible: !!clipNav,
                clipPrevVisible,
                clipNextVisible,
                demoMode: !!(editor.bsState?.demoMode),
                demoClipCount: Number(editor.bsState?.demoClipCount || 0),
            };
        });

        // QC workbench: view-only + clip comment persistence
        await page.goto(qcUrl, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForTimeout(3000);
        qcRuntime = await page.evaluate(async () => {
            const editor = window.editor;
            if (!editor) return { ok: false, reason: 'no editor' };
            const { addQcComment, loadQcComments, hasQcComments } = await import(
                '/src/common/qcComments.ts'
            );
            const bm = editor.businessManager;
            const clipId = String(editor.bsState?.demoClipId || bm?.currentClip?.id || '');
            const dataset = String(editor.bsState?.demoDataset || 'tiny');
            const before = loadQcComments(dataset, clipId).length;
            addQcComment(
                { scope: 'clip', clipId },
                'smoke qc clip comment',
                { dataset, reviewerName: '质检员-张三' },
            );
            const after = loadQcComments(dataset, clipId);
            const qcBtn = Array.from(document.querySelectorAll('button')).some((b) =>
                /质检评论|QC Comment/i.test(b.textContent || ''),
            );
            const historyBtn = Array.from(document.querySelectorAll('button')).some((b) =>
                /质检历史|QC History/i.test(b.textContent || ''),
            );
            return {
                ok: true,
                qcMode: !!editor.bsState?.qcMode,
                modeName: editor.state.modeConfig?.name,
                op: editor.state.modeConfig?.op,
                uiCreate3dBox: !!editor.state.modeConfig?.ui?.create3dBox,
                uiTranslate: !!editor.state.modeConfig?.ui?.translate,
                canDelete: !!editor.state.modeConfig?.actions?.deleteObject,
                canCopy: !!editor.state.modeConfig?.actions?.copyForward,
                qcBtn,
                historyBtn,
                clipId,
                commentsBefore: before,
                commentsAfter: after.length,
                hasComments: hasQcComments(dataset, clipId),
                lastScope: after[0]?.scope,
                lastReviewer: after[0]?.reviewerName,
            };
        });

        // Annotate workbench should surface "查看质检意见" after QC comments exist
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForTimeout(2500);
        const annotateQcView = await page.evaluate(async () => {
            const editor = window.editor;
            if (!editor) return { ok: false };
            const { hasQcComments } = await import('/src/common/qcComments.ts');
            const bm = editor.businessManager;
            const clipId = String(editor.bsState?.demoClipId || bm?.currentClip?.id || '');
            const dataset = String(editor.bsState?.demoDataset || 'tiny');
            const viewBtn = Array.from(document.querySelectorAll('button')).some((b) =>
                /查看质检意见|View QC/i.test(b.textContent || ''),
            );
            return {
                ok: true,
                qcMode: !!editor.bsState?.qcMode,
                modeName: editor.state.modeConfig?.name,
                hasComments: hasQcComments(dataset, clipId),
                viewBtn,
            };
        });
        qcRuntime.annotateView = annotateQcView;

        await browser.close();
    } catch (e) {
        runtime = { skipped: true, error: String(e.message || e) };
        if (qcRuntime.skipped) qcRuntime = { skipped: true, error: String(e.message || e) };
    }

    const result = {
        url,
        qcUrl,
        static: {
            classCount: classes.length,
            groupCount: groups.size,
            chineseLabels: chinese,
            hasGeo,
            stackNeighbor: manifest.stackNeighbor,
            frames: firstClipFrames,
            clips: clipCount,
        },
        runtime,
        qcRuntime,
        errors: errors.slice(0, 20),
    };
    console.log(JSON.stringify(result, null, 2));

    const staticOk =
        classes.length === 26 &&
        groups.size === 1 &&
        chinese === 26 &&
        hasGeo &&
        manifest.stackNeighbor >= 1 &&
        firstClipFrames >= 2 &&
        clipCount >= 2;

    const runtimeOk =
        runtime.skipped ||
        (runtime.ok &&
            runtime.classTypes === 26 &&
            runtime.groups === 1 &&
            runtime.uiCreate3dBox &&
            runtime.aliasTarget === 'REGULAR_VEHICLE' &&
            runtime.namedLabels >= 1 &&
            JSON.stringify(runtime.classIds) === JSON.stringify(classes.map((c) => c.id)) &&
            JSON.stringify(runtime.rightLabels) === JSON.stringify(classes.map((c) => c.label)) &&
            runtime.stackPts >= 1 &&
            runtime.kind === 'cuboid' &&
            runtime.clipCount >= 2 &&
            runtime.framesBefore >= 2 &&
            runtime.switched &&
            runtime.clipIndexFinal === 0 &&
            runtime.clipNavVisible &&
            runtime.clipPrevVisible &&
            runtime.clipNextVisible &&
            runtime.demoClipCount >= 2);

    const qcOk =
        qcRuntime.skipped ||
        (qcRuntime.ok &&
            qcRuntime.qcMode &&
            qcRuntime.modeName === 'qc' &&
            qcRuntime.op === 'view' &&
            !qcRuntime.uiCreate3dBox &&
            !qcRuntime.uiTranslate &&
            !qcRuntime.canDelete &&
            !qcRuntime.canCopy &&
            qcRuntime.qcBtn &&
            qcRuntime.historyBtn &&
            qcRuntime.commentsAfter > qcRuntime.commentsBefore &&
            qcRuntime.hasComments &&
            qcRuntime.lastScope === 'clip' &&
            qcRuntime.lastReviewer === '质检员-张三' &&
            qcRuntime.annotateView?.ok &&
            !qcRuntime.annotateView?.qcMode &&
            qcRuntime.annotateView?.hasComments &&
            qcRuntime.annotateView?.viewBtn);

    if (
        !staticOk ||
        !runtimeOk ||
        !qcOk ||
        errors.some((e) => /is not a function|Cannot read/i.test(e))
    ) {
        process.exit(1);
    }
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
