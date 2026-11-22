import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

// SonarQube rule S1077 (extended jsx-a11y/alt-text for <svg>)
sonarjs.rules['alt-text'] = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Image, area, button with image, object and svg elements should have an alternative text',
      url: 'https://sonarsource.github.io/rspec/#/rspec/S1077/javascript',
    },
    messages: {
      svgAltText: 'This <svg> lacks an accessible name; add a "title" child, "aria-label", or "aria-labelledby", or mark it as decorative (e.g. aria-hidden or role="presentation").',
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'svg') {
          return;
        }
        const attributes = node.attributes || [];
        if (attributes.some(attr => attr.type === 'JSXSpreadAttribute')) {
          return;
        }

        const ariaHidden = attributes.find(attr => attr.type === 'JSXAttribute' && attr.name.name === 'aria-hidden');
        if (ariaHidden && ariaHidden.value && (ariaHidden.value.value === 'true' || ariaHidden.value.expression?.value === true)) {
          return;
        }

        const role = attributes.find(attr => attr.type === 'JSXAttribute' && attr.name.name === 'role');
        if (role && role.value && ['presentation', 'none'].includes(role.value.value)) {
          return;
        }

        const ariaLabel = attributes.find(attr => attr.type === 'JSXAttribute' && attr.name.name === 'aria-label');
        if (ariaLabel && ariaLabel.value) {
          return;
        }

        const ariaLabelledby = attributes.find(attr => attr.type === 'JSXAttribute' && attr.name.name === 'aria-labelledby');
        if (ariaLabelledby && ariaLabelledby.value) {
          return;
        }

        const parent = node.parent;
        if (parent && parent.children) {
          const hasTitle = parent.children.some(
            child => child.type === 'JSXElement' && child.openingElement?.name?.name === 'title'
          );
          if (hasTitle) return;
        }

        context.report({
          node: node.name,
          messageId: 'svgAltText',
        });
      },
    };
  },
};

// SonarQube rule S7786 (prefer TypeError over Error for type checks)
sonarjs.rules['prefer-type-error'] = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Generic Error should not be used for type checks, use TypeError instead',
      url: 'https://sonarsource.github.io/rspec/#/rspec/S7786/javascript',
    },
    messages: {
      useTypeError: '`new Error()` is too unspecific for a type check. Use `new TypeError()` instead.',
    },
  },
  create(context) {
    function isTypeCheck(node) {
      if (!node) return false;
      if (node.type === 'BinaryExpression' && ['typeof', 'instanceof'].includes(node.operator)) return true;
      if (node.type === 'UnaryExpression' && node.operator === 'typeof') return true;
      if (node.type === 'CallExpression') {
        const callee = node.callee;
        if (callee.type === 'MemberExpression') {
          const obj = callee.object?.name;
          const prop = callee.property?.name;
          if ((obj === 'Number' && prop === 'isNaN') || (obj === 'Array' && prop === 'isArray')) return true;
        }
      }
      if (node.type === 'LogicalExpression') {
        return isTypeCheck(node.left) || isTypeCheck(node.right);
      }
      return false;
    }

    return {
      IfStatement(node) {
        if (!isTypeCheck(node.test)) return;
        const checkThrow = (stmt) => {
          if (!stmt) return;
          if (stmt.type === 'ThrowStatement' && stmt.argument?.type === 'NewExpression' && stmt.argument.callee?.name === 'Error') {
            context.report({
              node: stmt.argument,
              messageId: 'useTypeError',
            });
          }
          if (stmt.type === 'BlockStatement') {
            stmt.body.forEach(checkThrow);
          }
        };
        checkThrow(node.consequent);
      },
    };
  },
};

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
      // SonarQube S4036
      'sonarjs/no-os-command-from-path': 'warn',
      // SonarQube S5332
      'sonarjs/no-clear-text-protocols': 'warn',
      // SonarQube S1313
      'sonarjs/no-hardcoded-ip': 'warn',
      // SonarQube S1077
      'sonarjs/alt-text': 'warn',
      // SonarQube S6544 (mapped from @typescript-eslint/no-base-to-string)
      '@typescript-eslint/no-base-to-string': 'warn',
      // SonarQube S4123
      '@typescript-eslint/await-thenable': 'warn',
      // SonarQube async promise handling
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-misused-promises': 'warn',
      // SonarQube S7773
      'no-restricted-globals': [
        'warn',
        {
          name: 'parseInt',
          message: 'Prefer `Number.parseInt` over `parseInt`.',
        },
        {
          name: 'parseFloat',
          message: 'Prefer `Number.parseFloat` over `parseFloat`.',
        },
      ],
      // SonarQube S7786
      'sonarjs/prefer-type-error': 'warn',
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.test.ts'],
    rules: {
      'sonarjs/no-floating-point-equality': 'off',
      'sonarjs/no-clear-text-protocols': 'off',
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
