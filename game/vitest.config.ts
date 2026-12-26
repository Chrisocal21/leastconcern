import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Automatic tests (pnpm test). Not part of the game build.
// Windows: VS Code may open the folder as "c:\..." and Node as "C:\...". Vitest
// then loads itself twice and breaks, so pin the root with a capital drive letter.
const root = fileURLToPath(new URL('.', import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());

export default defineConfig({
  root,
  test: {
    include: ['tests/**/*.test.ts'],
    // The game loads its 3D models at start; there are none to load here.
    onConsoleLog: (log) => !/^\[(pieces|props)\]/.test(log),
  },
});
