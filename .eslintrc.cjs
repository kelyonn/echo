module.exports = {
  root: true,
  env: {
    browser: true,
    node: true,
    es2022: true,
  },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: {
      jsx: true,
    },
  },
  settings: {
    react: {
      version: 'detect',
    },
  },
  rules: {
    'react/react-in-jsx-scope': 'off',
    // The app uses no PropTypes and no TypeScript; this rule would demand
    // PropTypes on every component (it was 267 of 287 errors when .jsx
    // linting was switched on).
    'react/prop-types': 'off',
    // `_` and `_name` mark values dropped on purpose, e.g. removing a key by
    // destructuring: `const { [k]: _, ...rest } = obj`.
    'no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_', ignoreRestSiblings: true }],
  },
};
