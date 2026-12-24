import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Painel da equipe: site separado do app, publicado em outro endereço (painel/LEIAME.md).
export default defineConfig({
  root: 'painel',
  envDir: '..',
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  build: { outDir: '../dist-painel', emptyOutDir: true },
});
