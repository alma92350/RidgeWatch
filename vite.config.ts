import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

const version = (JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string }).version;
const build = new Date().toISOString().slice(0, 16).replace(/\D/g, ''); // e.g. 202611282130

/** Publishes version.json next to the page so a running game can tell when a newer build is live. */
const versionFile = (): Plugin => ({
  name: 'ridgewatch-version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, build }) });
  },
});

/**
 * Writes the build id and every hashed file into dist/sw.js (plan part 7.3), so each release installs a new
 * service worker that caches the whole game: an installed game plays offline from its first launch.
 */
const precache = (): Plugin => {
  let files: string[] = [];
  let outDir = 'dist';
  return {
    name: 'ridgewatch-precache',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    generateBundle(_o, bundle) {
      files = Object.keys(bundle).filter((f) => f.startsWith('assets/')).sort();
    },
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (!existsSync(sw)) return;
      const src = readFileSync(sw, 'utf8');
      if (!src.includes('/*__PRECACHE__*/ []')) throw new Error('sw.js: the precache marker is missing');
      writeFileSync(sw, src.replace("'__BUILD__'", JSON.stringify(build)).replace('/*__PRECACHE__*/ []', JSON.stringify(files.map((f) => `./${f}`))));
    },
  };
};

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version), __APP_BUILD__: JSON.stringify(build) },
  plugins: [versionFile(), precache()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
  test: {
    include: ['tests/**/*.test.ts'],
    globals: true,
    environment: 'node',
  },
});
