import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function buildAdminManifest() {
  const raw = fs.readFileSync(path.resolve(__dirname, 'public/manifest.json'), 'utf8')
  const manifest = JSON.parse(raw)
  return JSON.stringify(
    {
      ...manifest,
      name: 'QEC-School | Super Admin paneli',
      short_name: 'QEC-Admin',
      description: "QEC-School ta'lim platformasi Super Admin boshqaruv markazi",
      id: '/admin',
      start_url: '/admin',
      scope: '/admin',
      theme_color: '#0f172a',
      icons: (manifest.icons || []).map((icon) => ({
        ...icon,
        src: String(icon.src || '').replace('/teacher/', '/admin/'),
      })),
    },
    null,
    2,
  )
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isAdmin = mode === 'admin'
  return {
    base: isAdmin ? '/admin/' : '/teacher/',
    build: {
      outDir: isAdmin ? 'dist-admin' : 'dist',
    },
    plugins: [
      react(),
      isAdmin && {
        name: 'admin-pwa-transform',
        transformIndexHtml(html) {
          return html
            .replace("<title>QEC-School | O'qituvchi paneli</title>", '<title>QEC-School | Super Admin paneli</title>')
            .replace("content=\"QEC-O'qituvchi\"", 'content="QEC-Admin"')
            .replace('content="#4f46e5"', 'content="#0f172a"')
        },
        configureServer(server) {
          server.middlewares.use('/admin/manifest.json', (_req, res) => {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
            res.end(buildAdminManifest())
          })
        },
        closeBundle() {
          const outManifest = path.resolve(__dirname, 'dist-admin', 'manifest.json')
          if (fs.existsSync(path.dirname(outManifest))) {
            fs.writeFileSync(outManifest, `${buildAdminManifest()}\n`, 'utf8')
          }
        },
      },
    ].filter(Boolean),
    server: {
      host: '0.0.0.0',
      port: isAdmin ? 5175 : 5174,
      strictPort: true,
      proxy: {
        '/api': 'http://127.0.0.1:8000',
        '/uploads': 'http://127.0.0.1:8000',
      },
    },
  }
})
