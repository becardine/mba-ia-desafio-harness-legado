import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
const project = 'balcao-' + createHash('sha256').update(root).digest('hex').slice(0, 12)
const stateDir = join(root, '.balcao')
const stateFile = join(stateDir, 'state.json')
const uploadDir = join(stateDir, 'uploads')

function run(command, args, { cwd = root, env = process.env, capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  })

  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} falhou (${result.signal ?? result.status}).`)
  }
  return result.stdout
}

function compose(state, args, capture = false) {
  return run('docker', ['compose', '--project-name', project, '--env-file', '/dev/null',
    '--file', join(root, 'docker-compose.yml'), ...args], {
    capture,
    env: {
      ...process.env,
      COMPOSE_PROJECT_NAME: project,
      BALCAO_API_PORT: String(state?.apiPort ?? 0),
      BALCAO_WEB_PORT: String(state?.webPort ?? 0),
      BALCAO_JWT_SECRET: state?.jwtSecret ?? '',
      BALCAO_UPLOAD_DIR: uploadDir,
    },
  })
}

function readState() {
  try {
    return JSON.parse(readFileSync(stateFile, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return undefined
    throw error
  }
}

function writeState(state) {
  const temporary = join(stateDir, 'state-' + process.pid + '.json')
  writeFileSync(temporary, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 })
  renameSync(temporary, stateFile)
}

function requireSupportedNode() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 12)) {
    throw new Error(`Use Node.js 22.12 ou uma versão LTS mais recente. Versão atual ${process.version}.`)
  }
}

function installDependencies() {
  for (const directory of [root, join(root, 'api'), join(root, 'web')]) {
    run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: directory })
  }
  run('npm', ['exec', '--', 'prisma', 'generate'], { cwd: join(root, 'api') })
}

function listen(port) {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

async function reservePort(port) {
  try {
    return await listen(port ?? 0)
  } catch (error) {
    if (!port || !['EADDRINUSE', 'EACCES'].includes(error.code)) throw error
    return listen(0)
  }
}

async function selectPorts(state) {
  const running = new Set(compose(state, ['ps', '--status', 'running', '--services'], true)
    .trim().split(/\s+/))
  const reservations = []
  const next = { ...state, jwtSecret: state?.jwtSecret ?? randomBytes(32).toString('hex') }

  try {
    for (const [service, key] of [['api', 'apiPort'], ['web', 'webPort']]) {
      if (next[key] && running.has(service)) continue
      const server = await reservePort(next[key])
      reservations.push(server)
      next[key] = server.address().port
    }
    writeState(next)
    return next
  } finally {
    await Promise.all(reservations.map(server => new Promise(resolve => server.close(resolve))))
  }
}

function showAddresses(state) {
  console.log(`API      http://127.0.0.1:${state.apiPort}`)
  console.log(`Front    http://127.0.0.1:${state.webPort}`)
  console.log(`Banco    postgresql://db:5432/balcao (projeto ${project}, volume ${project}_pgdata)`)
  console.log(`Anexos   ${uploadDir}`)
}

async function up() {
  requireSupportedNode()
  run('git', ['rev-parse', '--show-toplevel'], { capture: true })
  run('docker', ['compose', 'version'], { capture: true })
  mkdirSync(uploadDir, { recursive: true })

  const previous = readState()
  compose(previous, ['build', 'api', 'web'])
  installDependencies()

  let state = await selectPorts(previous)
  const args = ['up', '--detach', '--no-build', '--wait', '--wait-timeout', '120']
  try {
    compose(state, args)
  } catch (error) {
    const retry = await selectPorts(state)
    if (retry.apiPort === state.apiPort && retry.webPort === state.webPort) throw error
    state = retry
    compose(state, args)
  }

  run('git', ['config', '--local', 'core.hooksPath', '.githooks'])
  showAddresses(state)
}

try {
  switch (process.argv[2]) {
    case 'up':
      await up()
      break
    case 'down':
      compose(undefined, ['down', '--remove-orphans'])
      break
    case 'status': {
      const state = readState()
      compose(state, ['ps', '--all'])
      if (state) showAddresses(state)
      break
    }
    default:
      throw new Error('Use npm run up, npm run down ou npm run status.')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
