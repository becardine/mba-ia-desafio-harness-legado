module.exports = {
  includeEntryExports: true,
  include: ['files', 'dependencies', 'exports', 'types', 'enumMembers', 'namespaceMembers'],
  entry: [
    'src/main.ts',
    'src/jobs/triage-worker.ts',
    'prisma/seed.ts',
    'src/**/*.test.ts',
    'test/integration/**/*.test.ts',
  ],
  project: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}', 'src/**/*.json', '!dist/**'],
  compilers: { json: () => '' },
}
