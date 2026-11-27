import tseslint from 'typescript-eslint'

const suppression = /^\s*(?:\*\s*)?(?:@ts-(?:ignore|expect-error|nocheck)\b|eslint(?:-(?:disable(?:-line|-next-line)?|enable|env))?(?:\s|$)|globals?(?:\s|$)|exported(?:\s|$))/m

const noSuppressions = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { forbidden: 'Remova a diretiva de supressão.' },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (suppression.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: 'forbidden' })
          }
        }
      },
    }
  },
}

export default [
  {
    files: ['{api,web}/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    linterOptions: { noInlineConfig: true },
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', {
        vars: 'all',
        args: 'all',
        argsIgnorePattern: '^_',
        reportUsedIgnorePattern: true,
        caughtErrors: 'all',
      }],
    },
  },
  {
    files: ['{api,web}/src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    plugins: { balcao: { rules: { 'no-suppressions': noSuppressions } } },
    rules: { 'balcao/no-suppressions': 'error' },
  },
]
