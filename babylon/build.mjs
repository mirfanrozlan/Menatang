import { build, context } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

export const shared = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  await mkdir('dist', { recursive: true })
  await copyFile('node_modules/@babylonjs/core/license.md', 'dist/Babylon-LICENSE.md')
  await copyFile('node_modules/@babylonjs/core/NOTICE.md', 'dist/Babylon-NOTICE.md')
  if(process.argv.includes('--gallery') || process.argv.includes('--lab')){
    await build({...shared,entryPoints:['src/gallery.ts'],outfile:'dist/gallery.js',minify:true})
    if(process.argv.includes('--gallery')) process.exit(0)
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
        : 'Menatang: http://127.0.0.1:4173/',
    )
  } else {
    await build(options)
    // Name the script and styles by content, so browsers never mix old and new files.
    if (!lab) {
      let page = await readFile('index.html', 'utf8')
      for (const file of ['dist/game.js', 'style.css']) {
        const text = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n')
        const version = createHash('sha256').update(text).digest('hex').slice(0, 10)
        page = page.replace(new RegExp('"' + file.replace('.', '\\.') + '(\\?v=\\w+)?"'), '"' + file + '?v=' + version + '"')
      }
      if (page !== (await readFile('index.html', 'utf8'))) await writeFile('index.html', page)
    }
  }
}
