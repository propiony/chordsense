import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss()],
  server: {
    // Song lookups go to the local server in apps/server.
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
})
