import { defineConfig } from 'vite';

const apiPort = Number(process.env.API_PORT || 3001);
const vitePort = Number(process.env.VITE_PORT || 5173);

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: vitePort,
    strictPort: true,
    proxy: {
      '/gf-api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
});
