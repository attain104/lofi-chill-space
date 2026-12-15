import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error Dev-only pure-Node middleware script
import { lofiTtsDevPlugin } from './scripts/viteTtsMiddleware.mjs';
// @ts-expect-error Dev-only pure-Node middleware script
import { lofiAiDevPlugin } from './scripts/viteAiMiddleware.mjs';

export default defineConfig({
  plugins: [react(), lofiTtsDevPlugin(), lofiAiDevPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        pet: 'pet.html',
      },
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (!normalized.includes('node_modules')) return undefined;
          if (
            normalized.includes('/react/') ||
            normalized.includes('/react-dom/') ||
            normalized.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (normalized.includes('dexie') || normalized.includes('zustand')) {
            return 'vendor-storage';
          }
          if (normalized.includes('lucide-react') || normalized.includes('@tauri-apps')) {
            return 'vendor-ui';
          }
          return undefined;
        },
      },
    },
  },
});
