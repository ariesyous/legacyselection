import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A relative base keeps asset links valid on GitHub Pages whatever the repo is called.
// `--mode single` packs everything into one HTML file, for sharing as a single page.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, outDir: mode === 'single' ? 'dist-single' : 'dist' },
}));
