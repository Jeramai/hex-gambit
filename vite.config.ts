import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const SW = 'sw.js'
const PUBLIC = fileURLToPath(new URL('public', import.meta.url))
const SKIP = /cyrillic|vietnamese|greek|\.woff$/

const publicFiles = (): string[] =>
  readdirSync(PUBLIC, { recursive: true, encoding: 'utf8' })
    .filter((name) => statSync(join(PUBLIC, name)).isFile())
    .map((name) => name.split('\\').join('/'))

const precache = (): Plugin => ({
  name: 'hex-gambit-precache',
  apply: 'build',
  generateBundle(_, bundle) {
    const worker = bundle[SW]
    if (worker?.type !== 'chunk') return
    const built = Object.keys(bundle).filter(
      (name) => name !== SW && !name.endsWith('.map') && !SKIP.test(name),
    )
    const extra = publicFiles()
    const files = [...built, ...extra].sort()
    const version = createHash('sha256')
    for (const name of built) {
      const output = bundle[name]
      version.update(name).update(output?.type === 'chunk' ? output.code : (output?.source ?? ''))
    }
    for (const name of extra) version.update(name).update(readFileSync(join(PUBLIC, name)))
    worker.code = worker.code
      .replace(/(["'`])__PRECACHE__\1/, JSON.stringify(files))
      .replace(/__VERSION__/, version.digest('hex').slice(0, 12))
  },
})

export default defineConfig({
  base: './',
  server: { port: 4350, strictPort: true },
  plugins: [precache()],
  build: {
    rolldownOptions: {
      input: { main: 'index.html', sw: 'src/pwa/sw.ts' },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? SW : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
})
