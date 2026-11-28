import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // Keep heavy optional modules out of initial pre-bundling when unused
    exclude: ['@duckdb/duckdb-wasm'],
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/maplibre-gl')) return 'maplibre';
          if (id.includes('node_modules/@deck.gl') || id.includes('node_modules/@luma.gl')) {
            return 'deck-gl';
          }
          if (id.includes('node_modules/@turf')) return 'turf';
          if (id.includes('node_modules/@duckdb/duckdb-wasm')) return 'duckdb-wasm';
          return undefined;
        },
      },
    },
  },
});
