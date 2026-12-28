import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode !== 'lan' && offlineShell()],
  server: { proxy: { '/api': 'http://127.0.0.1:3001' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:3001' } },
}))
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

function offlineShell() {
  return {
    name: 'zerogrid-offline',
    apply: 'build',
    transformIndexHtml() {
      return [
        { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/icon-192.png' } },
        { tag: 'meta', attrs: { name: 'theme-color', content: '#0b0d0e' } },
      ]
    },
    generateBundle(_, bundle) {
      const paths = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
        ...Object.keys(bundle).filter(name => name.startsWith('assets/')).map(name => '/' + name)]
      const source = readFileSync('sw.template.js','utf8')
        .replace('__VERSION__', JSON.stringify(randomUUID()))
        .replace('__ASSETS__', JSON.stringify(paths))
      this.emitFile({type:'asset',fileName:'sw.js',source})
    }
  }
}
