import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.mjs'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'sonarjs/cognitive-complexity': ['warn', 15],
      // Allow execution of system tools (ffmpeg) from PATH
      'sonarjs/no-os-command-from-path': 'off',
      // Allow ONVIF WSDL XML namespace URIs (http://www.onvif.org/...) and local camera HTTP
      'sonarjs/no-clear-text-protocols': 'off',
      // In IoT device controllers, default LAN IPs (192.168.x.x) are expected fallbacks
      'sonarjs/no-hardcoded-ip': 'off',
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.test.ts'],
    rules: {
      'sonarjs/no-floating-point-equality': 'off',
    },
  },
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/scratch/**',
      '**/.nx/**',
      'tools/python_cli/**',
      '**/*.d.ts',
    ],
  }
]);
