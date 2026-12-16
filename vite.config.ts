import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 주소가 https://gnookcookie.github.io/trip-ping/ 이므로 base를 맞춘다.
export default defineConfig({
  base: '/trip-ping/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: '트립핑',
        short_name: '트립핑',
        description: '고베·교토·나고야·게로 8박 9일 일정',
        lang: 'ko',
        start_url: '/trip-ping/',
        scope: '/trip-ping/',
        display: 'standalone',
        background_color: '#F7F8FC',
        theme_color: '#F7F8FC',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 앱 화면과 일정 데이터는 설치 시 미리 저장해 오프라인에서도 열린다.
        globPatterns: ['**/*.{js,css,html,png,svg,json,webp,jpg,jpeg}'],
        globIgnores: ['**/countries.json'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // 글꼴은 쓰는 글자 조각만 받아서 저장
            urlPattern: ({ request }) => request.destination === 'font',
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxEntries: 120 } },
          },
          {
            // 한 번 본 지도 타일은 저장해 두고 통신이 끊겨도 보이게
            urlPattern: ({ url }) => url.hostname.endsWith('openfreemap.org'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
