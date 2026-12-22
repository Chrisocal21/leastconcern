import { defineConfig } from 'vite';

// three, three/webgpu and three/tsl must share ONE copy of Three.js. Without
// this, the dev server bundles each entry on its own and node materials break
// ("builder.addContext is not a function").
export default defineConfig({
  resolve: { dedupe: ['three'] },
  optimizeDeps: { exclude: ['three'] },
});
