// https://nuxt.com/docs/api/configuration/nuxt-config

import { content } from './server/utils/content'
import { fileURLToPath } from 'node:url'
import { existsSync, readdirSync, type Dirent } from 'node:fs'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const contentDirectory = fileURLToPath(new URL('./content/', import.meta.url))

function findBooksDirectoryAtConfigRead() {
  if (!existsSync(contentDirectory)) return undefined
  try {
    const entry = readdirSync(contentDirectory, { withFileTypes: true }).find(
      (item) => item.isDirectory() && item.name.normalize('NFC') === 'Sách',
    )
    if (!entry) return undefined
    const directory = resolve(contentDirectory, entry.name)
    return existsSync(directory) ? directory : undefined
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

const booksDirectoryAtConfigRead = findBooksDirectoryAtConfigRead()

async function writeBookManifest() {
  const contentExists = existsSync(contentDirectory)
  let entries: Dirent[] = []
  let scanError: unknown

  try {
    if (contentExists) entries = await readdir(contentDirectory, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') scanError = error
  }

  console.log('[book-manifest] content directory exists:', contentExists)
  console.log(
    '[book-manifest] content subdirectories (NFC/NFD):',
    entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({
        name: entry.name,
        NFC: entry.name.normalize('NFC'),
        NFD: entry.name.normalize('NFD'),
      })),
  )

  const booksEntry = entries.find(
    (entry) => entry.isDirectory() && entry.name.normalize('NFC') === 'Sách',
  )
  const books: { title: string; category: string; path: string }[] = []
  if (booksEntry && !scanError) {
    const sourceDirectory = resolve(contentDirectory, booksEntry.name)
    try {
      const directories = await readdir(sourceDirectory, { withFileTypes: true })
      console.log(
        '[book-manifest] book directories found:',
        directories.filter((entry) => entry.isDirectory()).length,
      )
      directories.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
      const rootMarkdown = directories.filter(
        (entry) => entry.isFile() && /\.md$/i.test(entry.name),
      )
      for (const entry of rootMarkdown) {
        console.warn(`[book-manifest] bỏ qua sách không có nhóm: content/Sách/${entry.name}`)
      }

      for (const category of directories) {
        if (!category.isDirectory() || category.name.startsWith('.')) continue
        const categoryName = category.name.normalize('NFC')
        const files = await readdir(resolve(sourceDirectory, category.name), {
          withFileTypes: true,
        })
        files.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
        for (const file of files) {
          if (
            !file.isFile() ||
            !/\.md$/i.test(file.name) ||
            file.name.startsWith('.') ||
            /(?:~|\.tmp|\.temp|\.swp|\.swo)$/i.test(file.name)
          ) {
            continue
          }
          const title = file.name
            .replace(/\.md$/i, '')
            .replace(/^\d+\.(?=\D)\s*/, '')
            .normalize('NFC')
          books.push({
            title,
            category: categoryName,
            path: `/notes/Sách/${categoryName}/${file.name.replace(/\.md$/i, '').normalize('NFC')}`,
          })
        }
      }
      books.sort(
        (a, b) =>
          a.category.localeCompare(b.category, 'vi', { numeric: true }) ||
          a.title.localeCompare(b.title, 'vi', { numeric: true }),
      )
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') scanError = error
      books.length = 0
    }
  }

  const manifestDirectory = fileURLToPath(new URL('./.nuxt/generated-book-assets/', import.meta.url))
  await mkdir(manifestDirectory, { recursive: true })
  await writeFile(resolve(manifestDirectory, 'book-manifest.json'), JSON.stringify(books))

  if (scanError) throw scanError
  if (books.length === 0) {
    console.error(
      'Không tìm thấy content/Sách: kiểm tra con trỏ submodule content và .gitignore của repo content; production sẽ không có sách',
    )
    if (process.env.REQUIRE_BOOKS === '1') {
      throw new Error('Không tìm thấy sách trong content/Sách')
    }
  }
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
      ...(booksDirectoryAtConfigRead
        ? [
            {
              baseName: 'notes-books',
              dir: booksDirectoryAtConfigRead,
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
          ]
        : []),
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
