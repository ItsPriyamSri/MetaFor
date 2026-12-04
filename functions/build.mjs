import { build } from 'esbuild';

// Bundles src/ plus ../shared into lib/index.js. npm packages stay external and are installed
// from package.json during deploy (only the functions/ folder is uploaded).
await build({
  entryPoints: ['src/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  packages: 'external',
  sourcemap: true,
  logLevel: 'info',
});
