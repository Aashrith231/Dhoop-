import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: { watch: { awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 50 } } },
})
