import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // ملف الـ manifest مكتوب يدوياً في public/manifest.webmanifest
      manifest: false,
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png', 'images/**/*.webp'],
      workbox: {
        // نخزّن مسبقاً هيكل التطبيق فقط (حفاظاً على باقة بيانات الطالب)، وباقي الصفحات تُخزَّن عند أول زيارة
        globPatterns: [
          '**/*.{html,css,svg,png,webp,jpg}',
          'manifest.webmanifest',
          'assets/index-*.js',
          'assets/react-*.js',
          'assets/forms-*.js',
          'assets/icons-*.js',
          'assets/utils-*.js',
        ],
        // مفيش fallback من الكاش للتنقل: الصفحة بتيجي من الشبكة (NetworkFirst تحت)،
        // عشان الزائر ما يعلقش على نسخة قديمة بتشاور على ملفات اتشالت.
        navigateFallback: null,
        navigateFallbackDenylist: [/^\/__\//, /^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // صفحة HTML بنجيبها من الشبكة الأول: لو نزل إصدار جديد، الزائر بياخده فوراً
            // بدل ما يفضل على نسخة قديمة بتشاور على ملفات اتشالت من السيرفر (صفحة بيضاء).
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'app-pages',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 10 },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/assets/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'app-chunks',
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/i\.ytimg\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'youtube-thumbnails',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    // يسمح بالوصول عبر أي نطاق (معاينة على سحابة التطوير، نفق خارجي…) — للتطوير فقط
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // عدد أقل من الملفات = تحميل أول أسرع على النت الضعيف:
        // كل خدمات التطبيق في ملف واحد، وفايربيز في ملف لوحده، والمكتبات الكبيرة مفصولة.
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            if (id.includes('react-router') || id.includes('/react/') || id.includes('react-dom') || id.includes('scheduler')) return 'react';
            if (id.includes('react-hook-form') || id.includes('zod') || id.includes('@hookform')) return 'forms';
            if (id.includes('lucide-react')) return 'icons';
            if (id.includes('firebase') || id.includes('@firebase')) return 'firebase';
            return 'vendor';
          }
          if (id.includes('/src/services/') || id.includes('/src/lib/')) return 'app-core';
          return undefined;
        },
      },
    },
  },
});
