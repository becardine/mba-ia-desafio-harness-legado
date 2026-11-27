import { readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { repoPath } from './gates-arquitetura.mjs'

const knipExtensions = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.css', '.json'])

export async function unusedWebAssets(root) {
  const web = join(root, 'web')
  const files = await readdir(join(web, 'src'), { recursive: true, withFileTypes: true })
  const assets = files
    .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && !knipExtensions.has(extname(entry.name)))
    .map((entry) => repoPath(root, join(entry.parentPath, entry.name)))
  if (!assets.length) return []

  const findVite = createRequire(join(web, 'package.json'))
  const { build } = await import(pathToFileURL(findVite.resolve('vite')).href)
  const used = new Set()
  await build({
    root: web,
    logLevel: 'silent',
    build: {
      write: false,
      watch: null,
      copyPublicDir: false,
      minify: false,
      // Expose even small assets referenced by CSS and HTML in the virtual bundle.
      assetsInlineLimit: 0,
    },
    plugins: [{
      name: 'balcao-used-assets',
      generateBundle(_options, bundle) {
        for (const output of Object.values(bundle)) {
          const sources = output.type === 'asset' ? output.originalFileNames : Object.keys(output.modules)
          for (const source of sources) {
            used.add(repoPath(root, resolve(web, source.split(/[?#]/, 1)[0])))
          }
        }
      },
    }],
  })

  return assets
    .filter((file) => !used.has(file))
    .map((file) => ({ id: 'G10', file, detail: 'Asset sem referência no grafo do Vite' }))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(await unusedWebAssets(resolve(process.argv[2]))))
}
