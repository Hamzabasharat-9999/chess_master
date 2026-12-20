import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'vendor-firebase-auth', test: /node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)[\\/]/, priority: 25 },
            { name: 'vendor-firebase-db', test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/, priority: 24 },
            { name: 'vendor-firebase-core', test: /node_modules[\\/](@firebase|firebase)[\\/]/, priority: 20 },
            { name: 'vendor-chess', test: /node_modules[\\/](chess\.js|react-chessboard|@dnd-kit)[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  plugins: [
    react(),

    VitePWA({
      registerType: 'autoUpdate',

      includeAssets: [
        'icons/chess-master-192.png',
        'icons/chess-master-512.png',
      ],

      manifest: {
        name: 'Chess Master — Play with Purpose',
        short_name: 'Chess Master',
        description:
          'A polished chess arena with Stockfish AI, time controls, profiles, and match history.',
        theme_color: '#f8f7f3',
        background_color: '#f8f7f3',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',

        icons: [
          {
            src: '/icons/chess-master-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/chess-master-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/chess-master-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },

      workbox: {
        // Keep the normal app assets in the precache.
        globPatterns: [
          '**/*.{js,css,html,svg,png,ico,woff2,wasm}',
        ],

        // Stockfish's large WASM file must not be precached.
        globIgnores: ['**/stockfish/**'],

        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,

        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});