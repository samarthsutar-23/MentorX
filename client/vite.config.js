import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Enables React's automatic JSX runtime for all .jsx files.
export default defineConfig({
  plugins: [react()],
  // Lets phones and other devices on the same Wi-Fi reach the Vite dev server.
  server: { host: true }
});
