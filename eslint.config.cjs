const tseslint = require('typescript-eslint');

// typescript-eslint still calls the TypeScript 6 compiler API.
// `typescript` is the `@typescript/typescript6` alias (6.0.3).
// `tsc` comes from `@typescript/native` (TypeScript 7.1.2).
module.exports = tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'renderer/vendor/**',
      'renderer/js/**/*.js',
      'renderer/js/**/*.mjs',
      'src/**/*.js',
      'bionmaita/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.mts', '**/*.cts'],
    extends: [tseslint.configs.recommended],
    languageOptions: {
      parserOptions: {
        sourceType: 'module',
      },
    },
    rules: {
      // The migration keeps explicit any at DOM and IPC boundaries.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  {
    files: ['scripts/verify-installed-upgrade.cts'],
    rules: {
      // Callbacks passed to Playwright run in the renderer page, not in this process.
      '@typescript-eslint/ban-ts-comment': 'off',
    },
  },
);
