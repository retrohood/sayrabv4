import { cp, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function copyPublicShell() {
  let publicDir;
  let outDir;
  return {
    name: 'sayrab-cloud-catalog-build',
    configResolved(config) {
      publicDir = config.publicDir;
      outDir = resolve(config.root, config.build.outDir);
    },
    async writeBundle() {
      await mkdir(outDir, { recursive: true });
      for (const entry of await readdir(publicDir, { withFileTypes: true })) {
        if (entry.name === 'labwearos' || (!entry.isDirectory() && !entry.isFile())) continue;
        await cp(join(publicDir, entry.name), join(outDir, entry.name), { recursive: entry.isDirectory() });
      }
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const { SAYRAB_CLOUD_CATALOG_ONLY } = loadEnv(mode, process.cwd(), 'SAYRAB_');
  const cloudCatalogOnly = command === 'build' && SAYRAB_CLOUD_CATALOG_ONLY === 'true';
  return {
    plugins: [react(), tailwindcss(), ...(cloudCatalogOnly ? [copyPublicShell()] : [])],
    build: { copyPublicDir: !cloudCatalogOnly },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
      },
    },
  };
});
