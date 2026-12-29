import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pipelineApiPlugin } from './server/pipeline-api.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pipelineApiPlugin()],
  server: {
    watch: {
      // Applying new data rewrites the CSVs in public/; don't trigger a full page reload for that.
      ignored: ['**/pipeline-data/**', '**/public/*.csv'],
    },
  },
})
