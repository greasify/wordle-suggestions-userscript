import { defineConfig } from 'vite'
import userscript from 'vite-userscript-plugin'
import pkg from './package.json' with { type: 'json' }

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development'
  const homepage = isDev
    ? 'http://localhost:5173'
    : 'https://greasify.github.io/wordle-suggestions-userscript/'

  return {
    base: './',
    build: {
      minify: true,
      sourcemap: true,
    },
    plugins: [
      userscript({
        entry: 'src/index.ts',
        autoMetaUrls: true,
        header: {
          name: pkg.name,
          version: pkg.version,
          description: pkg.description,
          icon: 'greasify.svg',
          homepage,
          match: [
            'https://le-xot.dev/wordle',
          ],
          connect: [
            'greasify.github.io',
            'localhost',
          ],
        },
        server: {
          file: true,
        },
      }),
    ],
  }
})
