// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    rules: {
      // The package entry pulls in all ~2,000 icon modules, which dev builds
      // ship to the phone on every reload. Types are fine.
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react-native',
              message: "Import icons from '@/components/icons' (add new ones there).",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
]);
