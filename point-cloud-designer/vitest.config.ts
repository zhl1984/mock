import path from 'path';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [vue()],
    resolve: {
        alias: [
            { find: 'pc-render', replacement: path.resolve(__dirname, './src/packages/pc-render') },
            { find: 'pc-editor', replacement: path.resolve(__dirname, './src/packages/pc-editor') },
        ],
    },
    test: {
        environment: 'happy-dom',
        globals: true,
        setupFiles: ['./tests/unit/setup.ts'],
        include: ['tests/unit/**/*.spec.ts', 'tests/unit/**/*.test.ts'],
        restoreMocks: true,
        clearMocks: true,
    },
});
