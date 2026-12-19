import { build } from 'esbuild'
await build({
  entryPoints: ['aws/planner.ts'],
  outfile: 'aws/.bundle/api/planner.cjs',
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  bundle: true,
  minify: true,
  define: { 'import.meta.env': 'undefined' },
})
