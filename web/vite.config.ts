import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'PTIT Sport Coach - Chấm kỹ thuật thể thao',
        short_name: 'Sport Coach',
        description: 'Nhận xét tư thế bóng chuyền, bóng rổ bằng camera.',
        lang: 'vi', start_url: './', scope: './', display: 'standalone',
        theme_color: '#BC2626', background_color: '#FFFFFF',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3}'],
        globIgnores: ['mediapipe/**', 'models/**'],
        runtimeCaching: [{
          // The pose engine and model are large, so they are cached on first use instead of at install.
          urlPattern: ({ url }) => /\/(mediapipe|models)\//.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'pose-model-v1', cacheableResponse: { statuses: [200] } },
        }],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
