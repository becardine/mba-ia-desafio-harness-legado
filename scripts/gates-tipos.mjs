import { join } from 'node:path'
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

  // Types from dependencies remain available to resolve imports. Request diagnostics
  // on project files so our own declarations are checked without linting external types.
  const diagnostics = [...errors, ...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics()]
  for (const name of rootNames) {
    const file = program.getSourceFile(name)
    if (file) {
      diagnostics.push(...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file))
    }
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
