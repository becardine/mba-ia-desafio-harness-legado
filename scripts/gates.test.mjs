import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkArchitecture } from './gates-arquitetura.mjs'
import { projectTypes } from './gates-tipos.mjs'
import { unusedWebAssets } from './gates-assets.mjs'

function project(context, files) {
  const root = mkdtempSync(join(tmpdir(), 'balcao-arquitetura-'))
  context.after(() => rmSync(root, { recursive: true, force: true }))

  const compilerOptions = {
    module: 'esnext',
    moduleResolution: 'bundler',
    paths: {
      '@repos/*': ['./src/repositories/*'],
      '@backend/*': ['../api/src/*'],
    },
  }
  for (const [file, content] of Object.entries({
    'api/tsconfig.json': JSON.stringify({ compilerOptions, include: ['src'] }),
    'web/tsconfig.json': JSON.stringify({ compilerOptions, include: ['src'] }),
    ...files,
  })) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), content)
  }
  return root
}

function verify(context, files) {
  return checkArchitecture(project(context, files))
    .map(({ id, file }) => id + ' ' + file)
    .sort()
}

test('resolve aliases, reexports, import types and dynamic imports in layer rules', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/repositories/data.ts': 'export type Id = string',
    'api/src/http/errors.ts': 'export type Failure = { message: string }',
    'api/src/http/route.ts': 'export type { Id } from "@repos/data"',
    'api/src/services/report.ts': 'export type Failure = import("../http/errors").Failure',
    'api/src/services/ai.ts': 'export const load = () => import("openai/resources")',
    'api/src/domain/report.ts': 'import type { Failure } from "../http/errors"; export type Report = Failure',
    'web/config.mts': 'export type Id = import("@backend/repositories/data").Id',
  }), [
    'G12 api/src/domain/report.ts',
    'G4 api/src/http/route.ts',
    'G6 api/src/services/report.ts',
    'G7 api/src/services/ai.ts',
    'G8 web/config.mts',
  ])
})

test('detect type-only cycles through directory indexes and explicit JS extensions', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/services/a.ts': 'import type { B } from "./b"; export type A = B | string',
    'api/src/services/b/index.ts': 'import A = require("../a.js"); export type B = A.A[]',
    'api/src/services/dependent.ts': 'export type { A } from "./a"',
    'web/src/unrelated.ts': 'export const value = 1',
  }), [
    'G9 api/src/services/a.ts',
    'G9 api/src/services/b/index.ts',
  ])
})

test('detect environment access in computed, optional and destructured forms', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/services/a.ts': 'export const key = globalThis.process?.["env"].OPENAI_API_KEY',
    'api/src/services/b.ts': 'export const { ["env"]: values } = process',
    'api/src/services/c.ts': '// process.env\nexport const note = "process.env"',
    'api/src/config/runtime.ts': 'export const { env } = process',
    'web/src/client.ts': 'export const key = import.meta["env"].VITE_API_URL',
    'web/src/config/runtime.ts': 'export const key = import.meta.env.VITE_API_URL',
  }), [
    'G5 api/src/services/a.ts',
    'G5 api/src/services/b.ts',
    'G5 web/src/client.ts',
  ])
})

test('detect fixed loopback ports and the shared uploads path outside config', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/attachments.ts': 'export const directory = "/tmp/balcao/uploads"',
    'api/src/config/uploads.ts': 'export const directory = "/tmp/balcao/uploads"',
    'web/src/client.ts': 'export const endpoint = "https://[::1]:4000/api"',
    'web/src/config/env.ts': 'export const endpoint = "http://127.0.0.1:4000"',
    'web/src/dynamic.ts': 'export const api = (port: number) => \x60http://localhost:\x24{port}\x60',
    'web/src/suffix.ts': 'export const url = (id: string) => \x60http://localhost:4000/api/\x24{id}\x60',
  }), [
    'G13 api/src/attachments.ts',
    'G13 web/src/client.ts',
    'G13 web/src/suffix.ts',
  ])
})

test('ignore generated builds but keep sources in directories with the same name', (context) => {
  assert.deepEqual(verify(context, {
    'web/dist/assets/index.js': 'import "openai"',
    'web/src/dist/module.ts': 'import "openai"',
  }), ['G7 web/src/dist/module.ts'])
})

test('detect Node import-equals and compile-time property names for environment access', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/runtime.ts': 'import nodeProcess = require("node:process"); export const mode = nodeProcess.env.AI_MODE',
    'web/src/runtime.ts': 'export const url = import.meta["en" + "v"].VITE_API_URL',
  }), ['G5 api/src/runtime.ts', 'G5 web/src/runtime.ts'])
})

test('detect layer imports in JSDoc import types and import tags', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/domain/ticket.ts': 'export interface Ticket { id: string }',
    'web/src/alias.js': '/** @typedef {import("../../api/src/domain/ticket").Ticket} Ticket */\nexport const id = "1"',
    'web/src/tag.js': '/** @import { Ticket } from "../../api/src/domain/ticket" */\nexport const id = "1"',
  }), ['G8 web/src/alias.js', 'G8 web/src/tag.js'])
})

test('detect cycles that include a JavaScript JSDoc import type', (context) => {
  assert.deepEqual(verify(context, {
    'api/src/services/model.js': '/** @typedef {import("./feature").Feature} Feature */\nexport const rounds = 1',
    'api/src/services/feature.ts': 'import { rounds } from "./model"; export type Feature = typeof rounds',
  }), ['G9 api/src/services/feature.ts', 'G9 api/src/services/model.js'])
})

test('detect fixed loopback URLs with a protocol-relative scheme', (context) => {
  assert.deepEqual(verify(context, {
    'web/src/local.ts': 'export const endpoint = "//localhost:4000/api/health"',
    'web/src/remote.ts': 'export const endpoint = "//example.com:4000/api/health"',
  }), ['G13 web/src/local.ts'])
})

test('check local type declarations even when the project skips library checking', (context) => {
  const root = project(context, {
    'api/tsconfig.json': '{"compilerOptions":{"strict":true,"skipLibCheck":true},"include":["src"]}',
    'api/src/contrato.d.ts': 'export interface Ticket { payload: MissingPayload }',
  })
  const issues = projectTypes(root, 'api')
  assert.deepEqual(issues.map(({ id, file, detail }) => ({ id, file, code: detail.split(' ')[0] })), [
    { id: 'G1', file: 'api/src/contrato.d.ts', code: 'TS2304' },
  ])
})

test('report orphan JSON and unused enum and namespace exports', (context) => {
  const root = project(context, {
    'api/package.json': '{"name":"fixture","private":true}',
    'api/tsconfig.json': '{"compilerOptions":{"resolveJsonModule":true},"include":["src"]}',
    'api/src/main.ts': [
      'import data from "./used.json"',
      'import { Codes, Names } from "./values"',
      'console.log(data, Codes.Active, Names.Kept)',
    ].join('\n'),
    'api/src/used.json': '{"used": true}',
    'api/src/orphan.json': '{"orphan": true}',
    'api/src/values.ts': [
      'export enum Codes { Active, Inactive }',
      'export namespace Names { export const Kept = 1; export const Unused = 2 }',
    ].join('\n'),
  })
  const cwd = join(root, 'api')
  copyFileSync(new URL('../api/knip.config.js', import.meta.url), join(cwd, 'knip.config.js'))
  const knip = join(import.meta.dirname, '../node_modules/knip/bin/knip.js')
  const result = spawnSync(process.execPath, [knip, '--reporter', 'json', '--no-progress'], { cwd, encoding: 'utf8' })
  assert.equal(result.status, 1, result.stderr)
  const { issues } = JSON.parse(result.stdout)
  assert.deepEqual(issues.flatMap(({ file, files, enumMembers, namespaceMembers }) => [
    ...files.map(({ name }) => name),
    ...enumMembers.map(({ name }) => file + ' ' + name),
    ...namespaceMembers.map(({ name }) => file + ' ' + name),
  ]).sort(), ['src/orphan.json', 'src/values.ts Inactive', 'src/values.ts Unused'])
})

test('check syntactic errors in JSON loaded by the TypeScript program', (context) => {
  const root = project(context, {
    'api/tsconfig.json': '{"compilerOptions":{"module":"commonjs","esModuleInterop":true,"resolveJsonModule":true},"include":["src"]}',
    'api/src/main.ts': 'import data from "./info.json"; console.log(data)',
    'api/src/info.json': '{"example":}',
  })
  const issues = projectTypes(root, 'api')
  assert.ok(issues.some(({ id, file }) => id === 'G1' && file === 'api/src/info.json'), JSON.stringify(issues))
})

test('report orphan web assets while preserving real imports, CSS URLs and HTML assets', async (context) => {
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg>'
  const root = project(context, {
    'web/package.json': '{"name":"fixture","private":true,"type":"module"}',
    'web/index.html': '<link rel="icon" href="/src/assets/html.svg"><script type="module" src="/src/main.ts"></script>',
    'web/src/main.ts': [
      'import url from "./assets/script.svg"',
      'import inline from "./assets/inline.svg?inline"',
      'import "./style.css"',
      'console.log(url, inline)',
    ].join('\n'),
    'web/src/style.css': 'main { background: url("./assets/css.svg") }',
    'web/src/assets/html.svg': icon,
    'web/src/assets/script.svg': icon,
    'web/src/assets/inline.svg': icon,
    'web/src/assets/css.svg': icon,
    'web/src/assets/orphan.svg': icon,
    'web/src/assets/orphan.txt': 'arquivo sem referência',
  })
  const web = join(root, 'web')
  symlinkSync(fileURLToPath(new URL('../web/node_modules', import.meta.url)), join(web, 'node_modules'), 'junction')

  const issues = await unusedWebAssets(root)
  assert.deepEqual(issues.map(({ id, file }) => id + ' ' + file).sort(), [
    'G10 web/src/assets/orphan.svg',
    'G10 web/src/assets/orphan.txt',
  ])
  assert.equal(existsSync(join(web, 'dist')), false)
})
