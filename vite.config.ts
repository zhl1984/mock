import { fileURLToPath, URL } from 'node:url'

import legacy from '@vitejs/plugin-legacy'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { AntDesignVueResolver } from 'unplugin-vue-components/resolvers'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    vue(),
    Components({
      dts: 'src/types/components.d.ts',
      resolvers: [AntDesignVueResolver({ importStyle: false })],
    }),
    legacy({
      targets: ['Chrome >= 64', 'Edge >= 79', 'Firefox >= 67', 'Safari >= 12'],
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2015',
    minify: 'terser',
    sourcemap: true,
    emptyOutDir: true,
    terserOptions: {
      compress: {
        keep_infinity: true,
        drop_console: process.env.NODE_ENV !== 'development',
      },
    },
    chunkSizeWarningLimit: 2000,
  },
  server: {
    open: true,
    host: true,
    port: 3000,
    proxy: {
      // "/rock/mock/": {
      //   target: "http://192.168.16.38:40001",
      //   changeOrigin: true,
      //   rewrite: (path) => path.replace(/^\/rock\/mock/, "/mock/594"),
      //   ws: true,
      // },
      '/api': {
        target: 'http://192.168.13.234:8290',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\//, ''),
        ws: true,
      },
    },
  },
})
