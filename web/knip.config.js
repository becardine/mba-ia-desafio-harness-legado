import { preprocessCSS, resolveConfig } from 'vite'

const viteConfig = resolveConfig({}, 'build', 'production', 'production')

export default {
  includeEntryExports: true,
  include: ['files', 'dependencies', 'exports', 'types', 'enumMembers', 'namespaceMembers'],
  entry: ['src/main.tsx'],
  project: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}', 'src/**/*.{css,json}', '!dist/**'],
  compilers: {
    json: () => '',
    /**
     * @param {string} source
     * @param {string} file
     */
    async css(source, file) {
      const { deps } = await preprocessCSS(source, file, await viteConfig)
      return Array.from(deps ?? [], (dependency) => 'import ' + JSON.stringify(dependency) + ';').join('\n')
    },
  },
}
