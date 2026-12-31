import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Puertos fijos: el navegador guarda los ritmos por dirección, y cambiarla los escondería.
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: {
    include: ['pruebas/reglas/**/*.test.ts'],
  },
});
