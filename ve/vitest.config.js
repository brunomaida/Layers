// VE unit tests only (ve/test): separate from the app's vite.config.js, whose include is test/**/*.test.js at the repo root.
import { fileURLToPath } from 'node:url';

export default {
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: { include: ['test/**/*.test.js'] },
};
