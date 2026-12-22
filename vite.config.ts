import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

export default defineConfig({
  base: '/crypto-lab-silent-tally/',
  worker: { format: 'es' as const },
  plugins: [pyodideAssets(), pythonKit({ directory: 'python', fileName: 'silent-tally-python-kit.zip', prefix: 'silent-tally-python-kit' }), tailwindcss()],
  build: {
    outDir: 'dist',
    target: 'esnext',
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
});
