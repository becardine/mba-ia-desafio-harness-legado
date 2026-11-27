import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const examples = {
  G11: 'api/src/services/violacao-g11.ts',
  G12: 'api/src/domain/violacao-g12.ts',
  G13: 'web/src/endpoint-fixo.ts',
}
const rule = process.argv[2]

if (!Object.hasOwn(examples, rule) || process.argv.length !== 3) {
  console.error('Uso: npm run gates:exemplo -- <G11|G12|G13>')
  process.exit(2)
}

const file = examples[rule]
const target = join(root, file)
const template = join(import.meta.dirname, 'gates-exemplos', rule + '.ts.modelo')

try {
  writeFileSync(target, readFileSync(template), { flag: 'wx' })
} catch (error) {
  console.error('Não foi possível aplicar o exemplo em ' + file + '. ' + error.message)
  process.exit(2)
}

const restore = () => rmSync(target, { force: true })
process.once('exit', restore)
process.once('SIGINT', () => process.exit(130))
process.once('SIGTERM', () => process.exit(143))

try {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'gates.mjs')], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) throw result.error
  process.stdout.write(result.stdout)
  process.stderr.write(result.stderr)

  const expected = rule + ' ' + file
  const detected = result.status === 1 && result.stdout.split(/\r?\n/).includes(expected)
  console.log(detected ? 'Exemplo barrado e removido.' : 'O gate não acusou a violação esperada.')
  process.exitCode = detected ? 0 : 1
} finally {
  restore()
  process.removeListener('exit', restore)
}
