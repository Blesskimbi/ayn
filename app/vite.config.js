import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // Keep the bundle small and inspectable.
    target: 'es2020',
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
});
