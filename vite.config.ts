import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { localBackend } from './aws/planner.ts'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

// The dev server and preview call the same handler as API Gateway. The SDK
// points only at loopback here. No cloud credentials or external alerts.
function planner(): Plugin {
  function attach(server: import('vite').ViteDevServer | import('vite').PreviewServer) {
    const engine: ReturnType<typeof localBackend> =
      process.env.DHOOP_SAM === '1'
        ? createRequire(import.meta.url)(resolve('.aws-sam/build/Planner/planner.cjs')).localBackend(
            true,
          )
        : localBackend()
    const timer = setInterval(async () => {
      try {
        await engine.tick()
      } catch {
        console.warn('DynamoDB Local unavailable. Could not recheck laundry.')
      }
    }, 30 * 60_000)
    timer.unref()
    server.httpServer?.once('close', () => clearInterval(timer))
    server.middlewares.use('/api/planner', async (req, res) => {
      if (req.method !== 'POST') {
        res.writeHead(405).end()
        return
      }
      try {
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 4000) {
            res.writeHead(413).end()
            return
          }
        }
        const out = await engine.request({
          body,
          headers: { authorization: req.headers.authorization ?? '' },
        })
        res.writeHead(out.statusCode, out.headers).end(out.body)
      } catch {
        res.writeHead(500).end()
      }
    })
  }
  return { name: 'dhoop-local', configureServer: attach, configurePreviewServer: attach }
}

export default defineConfig({
  plugins: [react(), planner()],
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '**/*.{crt,pem}',
        '**/.git/**',
        '**/tmp/**',
        '**/output/**',
        '**/.aws-sam/**',
      ],
    },
    watch: {
      ignored: ['**/tmp/**', '**/output/**', '**/.aws-sam/**'],
      awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 50 },
    },
  },
})
