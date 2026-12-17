import fs from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Serves `public/assets/models/*` directly from disk in dev mode so newly added or updated
 * binary `.glb` files work immediately even while `public/assets/models/**` is excluded from
 * chokidar watching (avoiding Windows EBUSY file locks and stale Vite `publicFiles` cache).
 */
function servePublicModelsPlugin(): Plugin {
  const modelsDir = resolve(__dirname, 'public/assets/models');
  return {
    name: 'serve-public-models-fresh',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = req.url?.split('?')[0];
        if (!cleanUrl || !cleanUrl.startsWith('/assets/models/')) {
          return next();
        }
        const rel = decodeURIComponent(cleanUrl.slice('/assets/models/'.length));
        if (!rel || rel.includes('..') || rel.includes('/') || rel.includes('\\')) {
          return next();
        }
        const filePath = resolve(modelsDir, rel);
        let stat: fs.Stats;
        try {
          stat = fs.statSync(filePath);
        } catch {
          return next();
        }
        if (!stat.isFile()) {
          return next();
        }
        if (rel.toLowerCase().endsWith('.glb')) {
          res.setHeader('Content-Type', 'model/gltf-binary');
        }
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Cache-Control', 'no-cache');
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          if (!res.headersSent) res.statusCode = 500;
          res.end();
        });
        res.on('close', () => stream.destroy());
        stream.pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [servePublicModelsPlugin()],
  server: {
    watch: {
      // Avoid Windows EBUSY locks when dropping/updating binary .glb models or images live
      ignored: ['**/public/assets/models/**', '**/src/assets/**'],
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        lab: resolve(__dirname, 'lab.html'),
        guide: resolve(__dirname, 'guide.html'),
        animPreview: resolve(__dirname, 'anim-preview.html'),
      },
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/node_modules/three/')) {
            return 'three';
          }
          if (norm.includes('/src/render/models/')) {
            return 'furniture-models';
          }
          if (norm.includes('/src/render/vfx/')) {
            return 'vfx';
          }
          if (norm.includes('/src/audio/')) {
            return 'audio';
          }
          if (norm.includes('/src/dialogue/') || norm.includes('/src/data/')) {
            return 'dialogue-data';
          }
          if (norm.includes('/src/sim/activities/') || norm.includes('/src/sim/scenes/')) {
            return 'sim-directors';
          }
          return undefined;
        },
      },
    },
  },
});
