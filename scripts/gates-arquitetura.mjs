import { isAbsolute, join, relative, resolve } from 'node:path'
import ts from 'typescript'

const extensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']

export function projectFiles(directory) {
  return ts.sys.readDirectory(
    directory,
    extensions,
    [join(directory, 'node_modules'), join(directory, 'dist')],
    ['**/*'],
  )
}

export function readProject(directory) {
  const path = join(directory, 'tsconfig.json')
  const { config, error } = ts.readConfigFile(path, ts.sys.readFile)
  if (error) return { options: {}, fileNames: [], errors: [error] }
  return ts.parseJsonConfigFileContent(config, ts.sys, directory, undefined, path)
}

export function repoPath(root, file) {
  return relative(root, file).replaceAll('\\', '/')
}

function hasPackage(specifier, name) {
  return specifier === name || specifier.startsWith(name + '/')
}

function unwrap(node) {
  while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)
    || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node))) {
    node = node.expression
  }
  return node
}

function literal(node) {
  node = unwrap(node)
  if (node && ts.isStringLiteralLike(node)) return node.text
  if (node && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = literal(node.left)
    const right = literal(node.right)
    if (left !== undefined && right !== undefined) return left + right
  }
}

function propertyName(node) {
  if (!node) return
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) return node.text
  if (ts.isComputedPropertyName(node)) return literal(node.expression)
}

function member(node) {
  if (node && ts.isPropertyAccessExpression(node)) return [node.expression, node.name.text]
  if (node && ts.isElementAccessExpression(node)) return [node.expression, literal(node.argumentExpression)]
  return []
}

function isIdentifier(node, name) {
  node = unwrap(node)
  return !!node && ts.isIdentifier(node) && node.text === name
}

function isProcessModule(specifier) {
  return specifier === 'node:process' || specifier === 'process'
}

function isProcess(node, names) {
  node = unwrap(node)
  if (node && ts.isIdentifier(node)) return names.has(node.text)
  if (node && ts.isCallExpression(node) && isIdentifier(node.expression, 'require')) {
    return isProcessModule(literal(node.arguments[0]))
  }
  const [object, name] = member(node)
  return name === 'process' && (isIdentifier(object, 'global') || isIdentifier(object, 'globalThis'))
}

function isImportMeta(node) {
  node = unwrap(node)
  return !!node && ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.ImportKeyword && node.name.text === 'meta'
}

function readsEnvironment(node, isEnvironmentHost) {
  const [object, name] = member(node)
  if (name === 'env' && isEnvironmentHost(object)) return true

  if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && isEnvironmentHost(node.initializer)) {
    return node.name.elements.some((item) => propertyName(item.propertyName ?? item.name) === 'env')
  }

  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    && ts.isObjectLiteralExpression(node.left) && isEnvironmentHost(node.right)) {
    return node.left.properties.some((item) => propertyName(item.name) === 'env')
  }

  return false
}

function fixedLocalAddress(node) {
  if (!ts.isStringLiteralLike(node) && !ts.isTemplateHead(node)
    && !ts.isTemplateMiddle(node) && !ts.isTemplateTail(node)) return
  if (/(?:https?:)?\/\/(?:localhost|127\.0\.0\.1|\[::1\]):[0-9]+\b/i.test(node.text)) return 'URL de loopback com porta fixa'
  if (node.text.includes('/tmp/balcao/uploads')) return 'Pasta global de anexos fixa'
}

function importSpecifier(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isJSDocImportTag(node)) {
    return literal(node.moduleSpecifier)
  }
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return literal(node.moduleReference.expression)
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return literal(node.argument.literal)

  if (ts.isCallExpression(node)) {
    const callee = unwrap(node.expression)
    if (callee.kind === ts.SyntaxKind.ImportKeyword || isIdentifier(callee, 'require')) {
      return literal(node.arguments[0])
    }
  }
}

function processImports(source, report) {
  const names = new Set(['process'])
  for (const node of source.statements) {
    if (!isProcessModule(importSpecifier(node))) continue
    if (ts.isImportEqualsDeclaration(node)) names.add(node.name.text)
    if (!ts.isImportDeclaration(node)) continue
    const clause = node.importClause
    if (clause?.name) names.add(clause.name.text)
    const bindings = clause?.namedBindings
    if (bindings && ts.isNamespaceImport(bindings)) names.add(bindings.name.text)
    if (bindings && ts.isNamedImports(bindings)) {
      for (const { name, propertyName: imported } of bindings.elements) {
        if ((imported ?? name).text === 'env') report('G5', node, 'env importado de node:process')
        if ((imported ?? name).text === 'default') names.add(name.text)
      }
    }
  }
  return names
}

function resolveImport(specifier, file, options, cache) {
  const local = specifier.startsWith('.') || isAbsolute(specifier)
  // Vite query parameters select a loader, while keeping the same target file.
  const name = local ? specifier.split(/[?#]/, 1)[0] : specifier
  const { resolvedModule } = ts.resolveModuleName(name, file, options, ts.sys, cache)
  return {
    path: resolvedModule?.resolvedFileName ?? (local ? resolve(file, '..', name) : undefined),
    package: resolvedModule?.packageId?.name,
  }
}

function stronglyConnected(graph) {
  const stack = []
  const active = new Set()
  const order = new Map()
  const lowest = new Map()
  const components = []

  function visit(file) {
    order.set(file, order.size)
    lowest.set(file, order.get(file))
    active.add(file)
    stack.push(file)

    for (const target of graph.get(file)) {
      if (!order.has(target)) {
        visit(target)
        lowest.set(file, Math.min(lowest.get(file), lowest.get(target)))
      } else if (active.has(target)) {
        lowest.set(file, Math.min(lowest.get(file), order.get(target)))
      }
    }

    if (lowest.get(file) === order.get(file)) {
      const component = []
      let member
      do {
        member = stack.pop()
        active.delete(member)
        component.push(member)
      } while (member !== file)
      components.push(component)
    }
  }

  for (const file of graph.keys()) {
    if (!order.has(file)) visit(file)
  }
  return components
}

export function checkArchitecture(root) {
  const issues = []

  for (const app of ['api', 'web']) {
    const directory = join(root, app)
    const { options } = readProject(directory)
    const canonical = ts.sys.useCaseSensitiveFileNames ? (file) => file : (file) => file.toLowerCase()
    const cache = ts.createModuleResolutionCache(directory, canonical, options)
    const files = projectFiles(directory)
    const graph = new Map(files.map((file) => repoPath(root, file))
      .filter((file) => file.startsWith(app + '/src/'))
      .map((file) => [file, new Set()]))

    for (const file of files) {
      const path = repoPath(root, file)
      const code = ts.sys.readFile(file)
      if (code === undefined) throw new Error('Não foi possível ler ' + path)
      const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
      const outsideConfig = path.startsWith(app + '/src/') && !path.startsWith(app + '/src/config/')
      const report = (id, node, detail) => issues.push({
        id,
        file: path,
        location: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
        detail,
      })
      const names = outsideConfig && app === 'api' ? processImports(source, report) : new Set()
      const isEnvironmentHost = app === 'api' ? (node) => isProcess(node, names) : isImportMeta

      const visited = new WeakSet()

      function visit(node) {
        if (visited.has(node)) return
        visited.add(node)

        if (outsideConfig && readsEnvironment(node, isEnvironmentHost)) {
          report('G5', node, app === 'api' ? 'process.env' : 'import.meta.env')
        }

        if (outsideConfig) {
          const localAddress = fixedLocalAddress(node)
          if (localAddress) report('G13', node, localAddress)
        }

        const specifier = importSpecifier(node)
        if (specifier) {
          const target = resolveImport(specifier, file, options, cache)
          const dependency = target.path ? repoPath(root, target.path) : ''
          const imports = (name) => hasPackage(specifier, name) || target.package === name

          if (path.startsWith('api/src/http/')
            && (imports('@prisma/client') || dependency.startsWith('api/src/repositories/'))) {
            report('G4', node, specifier)
          }
          if (path.startsWith('api/src/services/')
            && (imports('express') || imports('multer') || dependency.startsWith('api/src/http/'))) {
            report('G6', node, specifier)
          }
          if (imports('openai') && !path.startsWith('api/src/integrations/')) {
            report('G7', node, specifier)
          }
          if (app === 'web' && dependency.startsWith('api/')) {
            report('G8', node, specifier)
          }
          if (path.startsWith('api/src/domain/') && !dependency.startsWith('api/src/domain/')) {
            report('G12', node, specifier)
          }
          if (graph.has(path) && graph.has(dependency)) graph.get(path).add(dependency)
        }

        ts.forEachChild(node, visit)
        for (const doc of node.jsDoc ?? []) visit(doc)
      }

      visit(source)
    }

    for (const component of stronglyConnected(graph)) {
      if (component.length === 1 && !graph.get(component[0]).has(component[0])) continue
      const detail = 'Ciclo entre: ' + component.slice().sort().join(', ')
      for (const file of component) issues.push({ id: 'G9', file, detail })
    }
  }

  return issues
}
