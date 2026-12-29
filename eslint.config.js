import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    rules: {
      // Hot-reload hint only; it doesn't affect the built app.
      'react-refresh/only-export-components': 'off',
      // Performance advice. The remaining cases reset a page number or load data, which is intended.
      'react-hooks/set-state-in-effect': 'off',
      // Only matters to the React Compiler, which this app doesn't use.
      'react-hooks/preserve-manual-memoization': 'off',
    },
  },
  {
    // Node-side code: auth server, pipeline API, build config
    files: ['server/**/*.js', 'nginx/**/*.js', 'vite.config.js', '*.cjs'],
    languageOptions: { globals: globals.node },
  },
])
