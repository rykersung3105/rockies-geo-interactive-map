import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function serveDistDataMiddleware(distDataDir: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url?.split('?')[0] ?? '';
    if (!rawUrl.startsWith('/dist-data/')) {
      next();
      return;
    }

    const relPath = decodeURIComponent(rawUrl.slice('/dist-data/'.length));
    const resolved = path.resolve(distDataDir, relPath);
    if (!resolved.startsWith(distDataDir) || !fs.existsSync(resolved)) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    const total = stat.size;
    const ext = path.extname(resolved).toLowerCase();
    const contentType =
      ext === '.pmtiles'
        ? 'application/vnd.pmtiles'
        : ext === '.tif' || ext === '.tiff'
          ? 'image/tiff'
          : 'application/octet-stream';

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Accept-Ranges, Content-Length, Content-Range, ETag',
    );
    res.setHeader('ETag', `"${stat.size}-${Math.floor(stat.mtimeMs)}"`);

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Content-Length', total);
      res.end();
      return;
    }

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${total}`);
        res.end();
        return;
      }

      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${total}`);
        res.end();
        return;
      }

      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', end - start + 1);
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Length', total);
    fs.createReadStream(resolved).pipe(res);
  };
}

function localDistDataRangePlugin(): Plugin {
  const distDataDir = path.resolve(process.cwd(), 'dist-data');
  const handler = serveDistDataMiddleware(distDataDir);
  return {
    name: 'local-dist-data-range-server',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  plugins: [react(), localDistDataRangePlugin()],
  optimizeDeps: {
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
