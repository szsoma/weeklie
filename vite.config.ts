import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { legalPages } from './legal-pages.ts'

/** Serves api/ics.ts during `npm run dev`; Vercel runs it as a function in production. */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      server.middlewares.use('/api/ics', async (req, res) => {
        try {
          const { handleIcs } = await server.ssrLoadModule('/api/ics.ts')
          const headers = new Headers({ 'content-type': 'application/json' })
          if (req.headers.authorization) headers.set('authorization', req.headers.authorization)
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const request = new Request(`http://localhost${req.originalUrl}`, {
            method: req.method,
            headers,
            body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
          })
          const response: Response = await handleIcs(request, env)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(await response.text())
        } catch (error) {
          res.statusCode = 500
          res.end(String(error))
        }
      })
    },
  }
}

export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', 'privacy.html', 'terms.html', 'tweek-alternative.html'],
      output: {
        codeSplitting: {
          // Libraries change less often than the app, so an update of Weekly doesn't download them again.
          groups: [{ name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|zustand|date-fns|@dnd-kit)[\\/]/ }],
        },
      },
    },
  },
  plugins: [
    devApi(),
    legalPages(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // What the app needs to work without a connection. The install icons are
      // 740 kB, and the browser fetches them itself when someone installs.
      injectManifest: {
        globPatterns: ['**/*.{js,css,html}', 'assets/geist-latin*.woff2', 'weekly-logo{,-light}.svg', 'icons/icon-192.png'],
      },
      includeManifestIcons: false,
      devOptions: {
        enabled: true,
      },
      manifest: {
        name: 'Weekly Planner',
        short_name: 'Weekly',
        theme_color: '#f5f5f3',
        background_color: '#f5f5f3',
        display: 'standalone',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-1024.png', sizes: '1024x1024', type: 'image/png' },
          { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
