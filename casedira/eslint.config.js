import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

const NO_STORAGE = 'This project does not use localStorage / sessionStorage (see CLAUDE.md).'
const STORAGE_NAMES = ['localStorage', 'sessionStorage']

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // A leading underscore marks a parameter that is deliberately unused (e.g. the stubbed
      // legacy methods in api.ts keep their signature). TypeScript's `noUnusedParameters`
      // already treats it that way; this makes ESLint agree. Unused variables still error.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // Bare `localStorage` ...
      'no-restricted-globals': [
        'error',
        ...STORAGE_NAMES.map((name) => ({ name, message: NO_STORAGE })),
      ],
      // ... and `window.localStorage` / `globalThis.localStorage`.
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].flatMap((object) =>
          STORAGE_NAMES.map((property) => ({ object, property, message: NO_STORAGE })),
        ),
      ],
    },
  },
  {
    // All URL query-string state goes through the engine in src/url (see CLAUDE.md "URL state").
    // The engine itself is the only place allowed to touch the router's search params.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/url/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-router-dom',
              importNames: ['useSearchParams', 'createSearchParams'],
              message: 'Read and write URL params through src/url (defineParams + useUrlParams).',
            },
            {
              name: 'react-router',
              importNames: ['useSearchParams', 'createSearchParams'],
              message: 'Read and write URL params through src/url (defineParams + useUrlParams).',
            },
          ],
        },
      ],
    },
  },
  {
    // LEGACY EXCEPTION: the original offline queue + data cache still use localStorage.
    // Remove this block when AppProvider is migrated off it.
    files: ['src/state/AppProvider.tsx'],
    rules: { 'no-restricted-globals': 'off' },
  },
])
