import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // GitHub Pages раздаёт проект из подпапки /<repo>/, поэтому там ссылки собираются относительными.
    // Для собственного домена или корня сайта задайте VITE_BASE, например VITE_BASE=/
    base: env.VITE_BASE || (mode === 'pages' ? './' : '/'),
    plugins: [react()],
    server: { port: 5173, strictPort: true, proxy: {
      '/api': { target: `http://127.0.0.1:${env.PORT || 3001}`, changeOrigin: true }
    } }
  };
});
