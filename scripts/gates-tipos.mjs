import { isAbsolute, join } from 'node:path'
import ts from 'typescript'
import { projectFiles, readProject, repoPath } from './gates-arquitetura.mjs'

export function projectTypes(root, app) {
  const directory = join(root, app)
  const { errors, options, fileNames } = readProject(directory)
  const rootNames = [...new Set([...fileNames, ...projectFiles(directory)])]
  const program = ts.createProgram({
    rootNames,
    options: { ...options, allowJs: true, checkJs: true, noEmit: true, skipLibCheck: false },
  })

  // The program also loads files such as JSON through imports. Check every
  // project source, including declarations, while using libraries for resolution.
  const diagnostics = [...errors, ...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics()]
  for (const file of program.getSourceFiles()) {
    const path = repoPath(directory, file.fileName)
    if (isAbsolute(path) || path.startsWith('../') || path.startsWith('node_modules/') || path.startsWith('dist/')) continue
    diagnostics.push(...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file))
  }

  return diagnostics.filter((error) => error.category === ts.DiagnosticCategory.Error)
    .map((error) => ({
      id: 'G1',
      file: error.file ? repoPath(root, error.file.fileName) : app + '/tsconfig.json',
      location: error.file && error.start !== undefined
        ? error.file.getLineAndCharacterOfPosition(error.start).line + 1
        : undefined,
      detail: 'TS' + error.code + ' ' + ts.flattenDiagnosticMessageText(error.messageText, ' '),
    }))
}
