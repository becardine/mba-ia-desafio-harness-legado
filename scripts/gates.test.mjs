import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { checkArchitecture } from './gates-arquitetura.mjs'

function verify(context, files) {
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
  return checkArchitecture(root)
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
