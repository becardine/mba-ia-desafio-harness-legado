import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { ESLint } from 'eslint'
import ts from 'typescript'
import { checkArchitecture, projectFiles, readProject, repoPath } from './gates-arquitetura.mjs'

const root = resolve(import.meta.dirname, '..')
const execute = promisify(execFile)

async function run(script, args, cwd) {
  try {
    const output = await execute(process.execPath, [script, ...args], {
      cwd,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
      maxBuffer: 16 * 1024 * 1024,
    })
    return { ...output, status: 0 }
  } catch (error) {
    if (typeof error.code !== 'number') throw error
    return { stdout: error.stdout, stderr: error.stderr, status: error.code }
  }
}

function projectTypes(app) {
  const directory = join(root, app)
  const { errors, options, fileNames } = readProject(directory)
  const program = ts.createProgram({
    rootNames: [...new Set([...fileNames, ...projectFiles(directory)])],
    options: { ...options, allowJs: true, checkJs: true, noEmit: true },
  })
  return [...errors, ...ts.getPreEmitDiagnostics(program)]
    .filter((error) => error.category === ts.DiagnosticCategory.Error)
    .map((error) => ({
      id: 'G1',
      file: error.file ? repoPath(root, error.file.fileName) : app + '/tsconfig.json',
      location: error.file && error.start !== undefined
        ? error.file.getLineAndCharacterOfPosition(error.start).line + 1
        : undefined,
      detail: 'TS' + error.code + ' ' + ts.flattenDiagnosticMessageText(error.messageText, ' '),
    }))
}

async function lint(app) {
  const eslint = new ESLint({ cwd: root, allowInlineConfig: false })
  const results = await eslint.lintFiles(projectFiles(join(root, app)))
  return results.flatMap(({ filePath, messages }) => messages.map((message) => ({
    id: message.ruleId === 'balcao/no-suppressions' ? 'G11' : 'G2',
    file: repoPath(root, filePath),
    location: message.line,
    detail: [message.ruleId, message.message].filter(Boolean).join(' '),
  })))
}

async function unitTests() {
  const directory = await mkdtemp(join(tmpdir(), 'balcao-testes-'))
  const outputFile = join(directory, 'vitest.json')
  try {
    const { status, stderr, stdout } = await run(
      join(root, 'api/node_modules/vitest/vitest.mjs'),
      ['run', '--config', 'vitest.config.mts', '--reporter=json', '--outputFile', outputFile],
      join(root, 'api'),
    )
    const report = await readFile(outputFile, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error
      return undefined
    })
    const suites = report ? JSON.parse(report).testResults : []
    const issues = suites.filter((suite) => suite.status === 'failed').flatMap((suite) => {
      const failures = suite.assertionResults.filter((test) => test.status === 'failed')
      const details = failures.length ? failures.map((test) => test.fullName) : [suite.message]
      return details.map((detail) => ({ id: 'G3', file: repoPath(root, suite.name), detail }))
    })
    if ((status !== 0 || !report) && !issues.length) {
      issues.push({ id: 'G3', file: 'api/vitest.config.mts', detail: stderr.trim() || stdout.trim() || 'Vitest sem relatório.' })
    }
    return issues
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

async function unused(app) {
  const cwd = join(root, app)
  const { status, stdout, stderr } = await run(
    join(root, 'node_modules/knip/bin/knip.js'),
    ['--reporter', 'json', '--no-progress', '--no-gitignore'],
    cwd,
  )

  let report
  try {
    report = JSON.parse(stdout)
  } catch {
    throw new Error(stderr.trim() || stdout.trim() || 'Knip sem relatório.')
  }
  const issues = report.issues.flatMap(({ file, owners, ...groups }) =>
    Object.entries(groups).flatMap(([kind, items]) => items.map((item) => ({
      id: 'G10',
      file: repoPath(root, resolve(cwd, file)),
      location: item.line,
      dependency: ['dependencies', 'devDependencies', 'optionalPeerDependencies'].includes(kind) ? item.name : undefined,
      detail: kind + ' ' + item.name,
    }))),
  )
  if (status !== 0 && issues.length === 0) throw new Error(stderr.trim() || 'Knip falhou sem identificar uma violação.')
  return issues
}

const checks = [
  { ids: ['G3'], file: 'api/vitest.config.mts', verify: unitTests },
  ...['api', 'web'].map((app) => ({ ids: ['G10'], file: app === 'api' ? 'api/knip.json' : 'web/knip.config.js', verify: () => unused(app) })),
  ...['api', 'web'].map((app) => ({ ids: ['G2', 'G11'], file: 'eslint.config.mjs', verify: () => lint(app) })),
  ...['api', 'web'].map((app) => ({ ids: ['G1'], file: app + '/tsconfig.json', verify: () => projectTypes(app) })),
  {
    ids: ['G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G12', 'G13'],
    file: 'scripts/gates-arquitetura.mjs',
    verify: () => checkArchitecture(root),
  },
]

const results = await Promise.all(checks.map(async ({ ids, file, verify }) => {
  try {
    return await verify()
  } catch (error) {
    return ids.map((id) => ({ id, file, detail: error.message }))
  }
}))
const issues = results.flat().sort((left, right) =>
  Number(left.id.slice(1)) - Number(right.id.slice(1))
  || left.file.localeCompare(right.file)
  || (left.location ?? 0) - (right.location ?? 0),
)

if (issues.length) {
  console.log('Detalhes')
  for (const { file, location, detail } of issues) {
    if (detail) console.log('  ' + file + (location ? ':' + location : '') + ' ' + detail)
  }
  console.log('\nViolações')
  for (const { id, file, dependency } of issues) {
    console.log([id, file, dependency].filter(Boolean).join(' '))
  }
  process.exitCode = 1
} else {
  console.log('G1 a G13 passaram.')
}
