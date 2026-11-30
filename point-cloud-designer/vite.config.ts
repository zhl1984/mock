const { defineConfig, mergeConfig } = require('vite');
const vue = require('@vitejs/plugin-vue');
const path = require('path');
const fs = require('fs');

const trialRoot = path.resolve(__dirname, './xtreme1-lidar-fusion-trial');

function contentTypeFor(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.json') return 'application/json; charset=utf-8';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.png') return 'image/png';
    if (ext === '.pcd') return 'application/octet-stream';
    return 'application/octet-stream';
}

/** Serve xtreme1-lidar-fusion-trial at /trial/* without copying binaries into public/ */
function trialDatasetPlugin() {
    return {
        name: 'serve-trial-dataset',
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                if (!req.url || !req.url.startsWith('/trial/')) return next();
                const urlPath = decodeURIComponent(req.url.split('?')[0].replace(/^\/trial\//, ''));
                const filePath = path.resolve(trialRoot, urlPath);
                if (!filePath.startsWith(trialRoot) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
                    res.statusCode = 404;
                    res.end('trial asset not found');
                    return;
                }
                res.setHeader('Content-Type', contentTypeFor(filePath));
                res.setHeader('Cache-Control', 'no-cache');
                fs.createReadStream(filePath).pipe(res);
            });
        },
        configurePreviewServer(server) {
            server.middlewares.use((req, res, next) => {
                if (!req.url || !req.url.startsWith('/trial/')) return next();
                const urlPath = decodeURIComponent(req.url.split('?')[0].replace(/^\/trial\//, ''));
                const filePath = path.resolve(trialRoot, urlPath);
                if (!filePath.startsWith(trialRoot) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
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

module.exports = defineConfig(({ mode }) => {
    const config = {
        base: '/',
        server: {
            open: '/index.html',
            host: true,
            port: 3200,
            fs: {
                allow: [__dirname, trialRoot],
            },
        },
        plugins: [
            vue(),
            trialDatasetPlugin(),
            {
                name: 'spa-root-fallback',
                configureServer(server) {
                    server.middlewares.use((req, _res, next) => {
                        if (req.url === '/' || req.url === '') {
                            req.url = '/index.html';
                        }
                        next();
                    });
                },
            },
        ],
        resolve: {
            alias: {
                '@': path.resolve(__dirname, '../src'),
                'pc-render': path.resolve(__dirname, './src/packages/pc-render'),
                'pc-editor': path.resolve(__dirname, './src/packages/pc-editor'),
            },
        },
    };
    return mergeConfig(config, getLocalConfig(mode));
});

function getLocalConfig(mode) {
    let file = path.resolve(__dirname, './vite.config.local.js');
    let config = {};
    if (fs.existsSync(file)) {
        try {
            config = require(file);
            if (typeof config === 'function') {
                config = config({ mode });
            }
        } catch (e) {}
    }
    return config;
}
