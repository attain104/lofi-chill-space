import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error Dev-only pure-Node middleware script
import { lofiTtsDevPlugin } from './scripts/viteTtsMiddleware.mjs';

export default defineConfig({
  plugins: [react(), lofiTtsDevPlugin()],
});
