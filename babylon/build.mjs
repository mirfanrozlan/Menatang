import { build, context } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// game.js only needs the seeded generator from the legacy Three.js world.
// Redirect that one edge for the experiment, without touching either file.
export const shared = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
  plugins: [
    {
      name: 'greenleaf-rng',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/world\.js$/ }, (args) => {
          if (args.importer === resolve('../js/game.js')) return { path: resolve('src/layout.ts') }
        })
      },
    },
  ],
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  await mkdir('dist', { recursive: true })
  await copyFile('node_modules/@babylonjs/core/license.md', 'dist/Babylon-LICENSE.md')
  await copyFile('node_modules/@babylonjs/core/NOTICE.md', 'dist/Babylon-NOTICE.md')
  if(process.argv.includes('--gallery')){
    await build({...shared,entryPoints:['src/gallery.ts'],outfile:'dist/gallery.js',minify:true})
    process.exit(0)
  }
  const lab = process.argv.includes('--lab')
  const options = {
    ...shared,
    entryPoints: ['src/main.ts'],
    define: { __WILDLIFE_LAB__: String(lab) },
    inject: lab ? ['src/lab.ts'] : [],
    outfile: lab ? 'dist/lab.js' : 'dist/game.js',
    minify: true,
    logLevel: 'info',
  }
  if (lab)
    await writeFile(
      'dist/lab.html',
      (await readFile('index.html', 'utf8'))
        .replace('<head>', '<head><base href="../">')
        .replace('dist/game.js', 'dist/lab.js'),
    )
  if (process.argv.includes('--serve')) {
    const ctx = await context(options)
    await ctx.watch()
    await ctx.serve({ servedir: '..', host: '127.0.0.1', port: lab ? 4181 : 4173 })
    console.log(
      lab
        ? 'Local wildlife lab · http://127.0.0.1:4181/babylon/dist/lab.html'
        : 'Greenleaf: http://127.0.0.1:4173/babylon/   Original: http://127.0.0.1:4173/',
    )
  } else await build(options)
}
