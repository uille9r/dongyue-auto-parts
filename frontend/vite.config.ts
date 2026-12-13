import { readdir } from 'node:fs/promises'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode, isPreview }) => {
  // Mount only the dedicated local image folder. Never copy it into dist.
  const localDir = command === 'serve' && !isPreview && mode === 'development'
    ? loadEnv(mode, '.', 'DONGYUE_').DONGYUE_PREVIEW_DIR
    : undefined

  return {
    plugins: [react(), localDir ? {
      name: 'local-trade-shows',
      configureServer(server) {
        server.middlewares.use('/__trade-shows', async (_req, res) => {
          const files = await readdir(localDir + '/home/trade-shows').catch(() => [])
          const photos = files.filter(file => /^(booth|products|visitors)\.(jpe?g|png|webp)$/i.test(file))
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(photos))
        })
      },
    } : false],
    define: {
      'import.meta.env.LOCAL_SHOWS': JSON.stringify(Boolean(localDir)),
    },
    publicDir: localDir || 'public',
    server: { host: '127.0.0.1' },
  }
})
