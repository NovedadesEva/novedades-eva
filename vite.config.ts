import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En desarrollo, las fotos las atiende wrangler (puerto 8787). "npm run dev" arranca los dos.
const servidor = 'http://127.0.0.1:8787';
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { '/api': servidor, '/fotos': servidor } },
});
