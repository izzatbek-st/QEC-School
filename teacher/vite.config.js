import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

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
        name: 'admin-html-transform',
        transformIndexHtml(html) {
          return html
            .replace("<title>QEC-School | O'qituvchi paneli</title>", '<title>QEC-School | Super Admin paneli</title>')
            .replace("content=\"QEC-O'qituvchi\"", 'content="QEC-Admin"')
            .replace('content="#4f46e5"', 'content="#0f172a"')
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
