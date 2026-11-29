import { defineConfig } from 'eslint/config';
import globals from 'globals';

export default defineConfig([
    {
        files: ['**/*.js'],
        languageOptions: { globals: globals.nodeBuiltin },
        rules: {
            'array-callback-return': 'error',
            'eqeqeq': 'error',
            'no-dupe-keys': 'error',
            'no-unreachable': 'error',
            'no-undef': 'error',
            'no-unused-vars': 'error',
            'prefer-const': 'error'
        }
    },
    {
        // Puppeteer callbacks in these files also execute in the browser.
        files: ['lib/browser.js', 'test/converter.test.js'],
        languageOptions: { globals: { document: 'readonly', getComputedStyle: 'readonly' } }
    }
]);
