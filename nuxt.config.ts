// https://nuxt.com/docs/api/configuration/nuxt-config

import { content } from './server/utils/content'
import { fileURLToPath } from 'node:url'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'

async function writeBookManifest() {
  const contentDirectory = fileURLToPath(new URL('./content/', import.meta.url))
  const booksDirectory = fileURLToPath(new URL('./content/Sách/', import.meta.url))

  async function findFirstMarkdown(directory: string): Promise<string | undefined> {
    const entries = await readdir(directory, { withFileTypes: true })
    entries.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
    for (const entry of entries) {
      if (entry.name.startsWith('.') || /(?:~|\.tmp|\.temp|\.swp|\.swo)$/i.test(entry.name)) continue
      const path = resolve(directory, entry.name)
      if (entry.isFile() && entry.name.endsWith('.md')) return path
      if (entry.isDirectory()) {
        const nested = await findFirstMarkdown(path)
        if (nested) return nested
      }
    }
  }

  const entries = await readdir(contentDirectory, { withFileTypes: true })
  const booksEntry = entries.find(
    (entry) => entry.isDirectory() && entry.name.normalize('NFC') === 'Sách',
  )
  const sourceDirectory = booksEntry ? resolve(contentDirectory, booksEntry.name) : booksDirectory
  const directories = await readdir(sourceDirectory, { withFileTypes: true })
  directories.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
  const books: { title: string; path: string }[] = []
  for (const entry of directories) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const firstFile = await findFirstMarkdown(resolve(sourceDirectory, entry.name))
    if (!firstFile) continue
    const file = relative(sourceDirectory, firstFile)
    books.push({
      title: entry.name.normalize('NFC'),
      path: `/notes/Sách/${file.replace(/\.md$/i, '').split(sep).join('/').normalize('NFC')}`,
    })
  }

  if (books.length === 0 && (process.env.VERCEL || process.env.CI)) {
    throw new Error('No books found in content/Sách; refusing to build an empty book manifest')
  }

  const manifestDirectory = fileURLToPath(new URL('./.nuxt/generated-book-assets/', import.meta.url))
  await mkdir(manifestDirectory, { recursive: true })
  await writeFile(resolve(manifestDirectory, 'book-manifest.json'), JSON.stringify(books))
}

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  watch: ['~/uno.config.ts'],
  modules: [
    '@unocss/nuxt',
    '@formkit/auto-animate',
    '@vueuse/nuxt',
    'motion-v/nuxt',
    '@nuxtjs/supabase',
    'nuxt-echarts',
    '@nuxt/eslint',
    '@vite-pwa/nuxt', // 'nuxt-easy-lightbox',
    '@regle/nuxt',
    '@nuxtjs/cloudinary',
    '@vercel/speed-insights',
    '@nuxt/image',
    '@comark/nuxt',
    '@nuxtjs/google-fonts',
  ],
  image: {
    dir: '~~/content', // src paths are now relative to content/
  },
  nitro: {
    watchOptions: {
      ignored: [
        '**/.content/**',
        '**/.nuxt/**',
        '**/.output/**',
        '**/public/data/exams/**',
        '**/public/audios/**',
      ],
    },
    serverAssets: [
      { baseName: 'comark', dir: fileURLToPath(new URL('./.content', import.meta.url)) },
      // raw .md + images, bundled into the Vercel function (used by the PDF export)
      {
        baseName: 'notes-raw',
        dir: fileURLToPath(new URL('./content', import.meta.url)),
        ignore: ['Sách/**', 'Sa\u0301ch/**'],
      },
      {
        baseName: 'notes-books',
        dir: fileURLToPath(new URL('./content/Sách', import.meta.url)),
        pattern:
          '**/*.{md,MD,png,PNG,jpg,JPG,jpeg,JPEG,gif,GIF,webp,WEBP,avif,AVIF,svg,SVG,ico,ICO,bmp,BMP,mp4,MP4,webm,WEBM,ogg,OGG,mp3,MP3,wav,WAV,aac,AAC,pdf,PDF}',
        ignore: [
          '**/.DS_Store',
          '**/._*',
          '**/*~',
          '**/*.tmp',
          '**/*.temp',
          '**/*.swp',
          '**/*.swo',
          '**/.#*',
        ],
      },
      {
        baseName: 'notes-books-manifest',
        dir: fileURLToPath(new URL('./.nuxt/generated-book-assets/', import.meta.url)),
        pattern: 'book-manifest.json',
      },
      // TTF fonts with Vietnamese glyphs for the PDF export (put them in server/assets/fonts/)
      {
        baseName: 'pdf-fonts',
        dir: fileURLToPath(new URL('./server/assets/fonts', import.meta.url)),
      },
    ],
    publicAssets: [
      {
        dir: fileURLToPath(new URL('./content', import.meta.url)),
        baseURL: '/media',
        maxAge: 60 * 60 * 24,
      },
    ],
  },
  vue: {
    compilerOptions: {
      isCustomElement: (tag) => tag === 'markmap-view',
    },
  },
  vite: {
    server: {
      watch: {
        ignored: [
          '**/.content/**',
          '**/.nuxt/**',
          '**/.output/**',
          '**/public/data/exams/**',
          '**/public/audios/**',
          '**/node_modules/**',
        ],
      },
    },
    optimizeDeps: {
      include: [
        '@internationalized/date',
        'reka-ui',
        'elkjs',
        'elkjs/lib/elk.bundled.js',
        '@comark/vue',
        '@giscus/vue',
        '@markmap/element',
        '@regle/core',
        '@regle/rules',
        '@tanstack/vue-table',
        '@yeger/vue-masonry-wall',
        'abcjs',
        'comark',
        'comark-content/client',
        'comark-content/plugins/sqlite-full-text-search/client',
        // 'comark-ui/vue',
        'comark/parse',
        'd3-selection',
        'd3-transition',
        'markdown-it-multimd-table',
        'force-graph',
        'exceljs',
        'vue-easy-lightbox',
      ],
    },
    resolve: {
      dedupe: ['d3-selection', 'd3-transition', 'd3-zoom', 'd3-interpolate'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('echarts') || id.includes('zrender')) return 'vendor-echarts'
            if (id.includes('exceljs')) return 'vendor-excel'
            if (id.includes('@nuxtjs/cloudinary') || id.includes('cloudinary'))
              return 'vendor-cloudinary'
            if (id.includes('reka-ui')) return 'vendor-reka'
          },
        },
      },
    },
  },
  build: {
    analyze: {
      template: 'raw-data', // was 'json' -- invalid
      filename: 'stats.json',
    },
  },
  routeRules: {
    '/manifest.webmanifest': { ssr: false, prerender: false },
    '/dev-sw.js': { ssr: false, prerender: false },
    '/sw.js': { ssr: false, prerender: false },
    '/musical': { prerender: true },
    '/gallery': { prerender: true },
    '/': { prerender: true },
    '/notes': { prerender: true },
    '/giscus/**': { headers: { 'access-control-allow-origin': 'https://giscus.app' } },
    // All other pages remain dynamic SSR (default)
    // '/fitness': { ssr: true },   ← implicit, no rule needed
  },
  runtimeConfig: {
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
    cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
    cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  googleFonts: {
    families: {
      Inter: [400, 500, 600, 700],
      'Space Grotesk': [400, 500, 600, 700],
    },
    subsets: ['latin', 'vietnamese'],
    display: 'swap',
    download: true, // self-host the font files at build time
    preload: true,
  },
  echarts: {
    renderer: 'canvas',
    charts: ['LineChart', 'PieChart', 'HeatmapChart'],
    components: [
      'GridComponent',
      'TooltipComponent',
      'LegendComponent',
      'CalendarComponent',
      'VisualMapComponent',
    ],
  },
  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    layoutTransition: { name: 'layout', mode: 'out-in' },
    head: {
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'theme-color', content: '#9d2f63' },
      ],
      style: [
        {
          innerHTML: `html{background:#fafaf9}html.dark{background:#1c1917}`,
          tagPriority: 'critical',
        },
      ],
      script: [
        {
          innerHTML: `(function(){var c=document.cookie.match(/theme-preference=([^;]+)/);var p=c?c[1]:'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.classList.toggle('dark',d)})()`,
          type: 'text/javascript',
          tagPosition: 'head',
          tagPriority: 'critical',
        },
      ],
    },
  },
  components: [
    {
      path: '~/components',
      pathPrefix: false,
    },
  ],
  hooks: {
    'nitro:build:before': writeBookManifest,
    'prerender:routes': async (ctx) => {
      const pages = await content.list()
      for (const page of pages) {
        ctx.routes.add(page.path)
      }
    },
  },
  supabase: {
    useSsrCookies: true, // This should be true for SSR support
    redirect: false,
  },
  pwa: {
    registerType: 'autoUpdate',
    injectRegister: null, // disable auto-registration -- we'll register manually, deferred
    manifest: {
      name: 'Isolde',
      short_name: 'Isolde',
      theme_color: '#a855f7',
      background_color: '#a855f7',
      //   background_color: '#1c1917',
    },
    pwaAssets: {
      image: 'public/logo.svg',
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,png,svg,ico}'],
      navigateFallback: '/',
      navigateFallbackDenylist: [/^\/api\//], // optional, good practice
      maximumFileSizeToCacheInBytes: 3000000,
    },
    client: {
      installPrompt: true,
      periodicSyncForUpdates: 3600,
    },
    devOptions: {
      enabled: false,
      type: 'module',
      suppressWarnings: true,
    },
  },
})
