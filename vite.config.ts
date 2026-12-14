import { sample } from './server/sample.ts'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { api } from './server/api.ts'
import { localStore } from './server/local.ts'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'gec-local',
      apply: 'serve',
      configureServer(server) {
        const env = loadEnv('development', process.cwd(), 'GEC_')
        const store = localStore()
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/api/')) return next()
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk)
          const request = new Request('http://' + req.headers.host + req.url, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          })
          const demo =
            req.method === 'GET' &&
            req.url === '/api/data' &&
            !env.GEC_SHAREPOINT_URL &&
            !env.GEC_ADMIN_PASSWORD &&
            !env.GEC_ADMIN_EMAIL &&
            !(await store.read('snapshot'))
          const response = demo ? Response.json(sample()) : await api(request, store, env, true)
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(Buffer.from(await response.arrayBuffer()))
        })
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.gec/**', '**/*.xlsx'] },
  },
})
