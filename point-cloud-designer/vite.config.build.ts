import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';
import fs from 'fs';

const trialRoot = path.resolve(__dirname, './xtreme1-lidar-fusion-trial');
const skipTrialCopy = ['0', 'false', 'no', 'off'].includes(
    String(process.env.COPY_TRIAL || '')
        .toLowerCase()
        .trim(),
);

function contentTypeFor(filePath: string) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.json') return 'application/json; charset=utf-8';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.png') return 'image/png';
    if (ext === '.pcd') return 'application/octet-stream';
    return 'application/octet-stream';
}

function copyDirSync(src: string, dest: string) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const from = path.join(src, entry.name);
        const to = path.join(dest, entry.name);
        if (entry.isDirectory()) copyDirSync(from, to);
        else if (entry.isFile()) fs.copyFileSync(from, to);
    }
}

/**
 * - closeBundle: copy xtreme1-lidar-fusion-trial → dist/trial so static nginx/serve works
 * - configurePreviewServer: keep /trial/* for `vite preview` even if COPY_TRIAL=0
 * Skip copy with COPY_TRIAL=0 when only shipping the tiny public/demo dataset.
 */
function trialDatasetPlugin() {
    return {
        name: 'serve-trial-dataset',
        closeBundle() {
            if (skipTrialCopy) {
                console.log('[trial] COPY_TRIAL=0 — skip copying trial into dist');
                return;
            }
            if (!fs.existsSync(trialRoot)) {
                console.warn(
                    '[trial] xtreme1-lidar-fusion-trial missing — dist will not include /trial/*',
                );
                return;
            }
            const outDir = path.resolve(__dirname, 'dist');
            const dest = path.join(outDir, 'trial');
            copyDirSync(trialRoot, dest);
            console.log('[trial] copied xtreme1-lidar-fusion-trial → dist/trial');
        },
        configurePreviewServer(server: any) {
            server.middlewares.use((req: any, res: any, next: any) => {
                if (!req.url || !req.url.startsWith('/trial/')) return next();
                const urlPath = decodeURIComponent(req.url.split('?')[0].replace(/^\/trial\//, ''));
                const filePath = path.resolve(trialRoot, urlPath);
                if (
                    !filePath.startsWith(trialRoot) ||
                    !fs.existsSync(filePath) ||
                    !fs.statSync(filePath).isFile()
                ) {
                    res.statusCode = 404;
                    res.end('trial asset not found');
                    return;
                }
                res.setHeader('Content-Type', contentTypeFor(filePath));
                fs.createReadStream(filePath).pipe(res);
            });
        },
    };
}

export default defineConfig({
    base: '/',
    plugins: [
        // 父工程 Vite6 不导出 Vite2 的虚拟预加载模块；交还本次构建的加载器处理。
        {
            name: 'point-cloud-shared-mock-compat',
            enforce: 'pre',
            resolveId(id) {
                if (id === 'vite/preload-helper') return id;
            },
        },
        vue(),
        trialDatasetPlugin(),
    ],
    resolve: {
        dedupe: ['vue'],
        alias: {
            '@': path.resolve(__dirname, '../src'),
            // 子工程只需点云批注样例，不打入整个管理端的业务 mock。
            './bundled-mock-storage': path.resolve(
                __dirname,
                './src/common/bundledQcMockStorage.ts',
            ),
            'pc-render': path.resolve(__dirname, './src/packages/pc-render'),
            'pc-editor': path.resolve(__dirname, './src/packages/pc-editor'),
        },
    },
    build: {
        outDir: 'dist',
    },
});
