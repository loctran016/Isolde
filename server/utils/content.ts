// server/utils/content.ts
import { comarkContent } from 'comark-content'
import { defineComarkPlugin } from 'comark'
import type { MarkdownItPlugin } from 'comark'
import media from 'comark-content/plugins/media'
import fs from 'comark-content/sources/fs'
import mermaid from 'comark/plugins/mermaid'
import toc from 'comark/plugins/toc'
import { withSnapshot } from 'comark-content/sources/snapshot'
import markdownItMultiMDTable from 'markdown-it-multimd-table'
import { readdir, stat } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
// import comarkUi from 'comark-ui/html' // server side: use the framework-free entry, not comark-ui/vue

import sqliteWasm from 'comark-content/database/sqlite-wasm'
import sqliteFullTextSearch from 'comark-content/plugins/sqlite-full-text-search'
import pdf from './pdf-plugin'

// const { plugins: comarkUiPlugins } = comarkUi()

const multiMDTablePlugin: MarkdownItPlugin = (md) => {
  md.use(markdownItMultiMDTable, { multiline: true, rowspan: true, headerless: true })
}

const multiMDTable = defineComarkPlugin(() => ({
  name: 'multiMDTable',
  markdownItPlugins: [multiMDTablePlugin],
}))

const createMarkdownPlugins = () => [mermaid(), toc(), multiMDTable()]
const booksDirectory = import.meta.dev ? resolve(process.cwd(), 'content', 'Sách') : ''
const bookAssetName = 'assets:notes-books'
const bookAssetStorage = async () => {
  const { useStorage } = await import('nitropack/runtime')
  return useStorage(bookAssetName)
}
const normalizeAssetPath = (key: string) =>
  key.replaceAll('\\', '/').replaceAll(':', '/').replace(/^\/+/, '').normalize('NFC')

let bookAssetKeyMapPromise: Promise<Map<string, string>> | undefined

async function getBookAssetKeyMap() {
  if (!bookAssetKeyMapPromise) {
    bookAssetKeyMapPromise = bookAssetStorage()
      .then(async (storage) => {
        const keys = await storage.getKeys()
        return new Map(keys.map((key) => [normalizeAssetPath(key), key]))
      })
      .catch((error) => {
        bookAssetKeyMapPromise = undefined
        throw error
      })
  }
  return bookAssetKeyMapPromise
}

async function findBookAssetKey(path: string) {
  const [storage, keyMap] = await Promise.all([bookAssetStorage(), getBookAssetKeyMap()])
  return {
    storage,
    key: keyMap.get(normalizeAssetPath(path)),
  }
}

async function getBookAsset(path: string, raw = false): Promise<unknown> {
  const { storage, key } = await findBookAssetKey(path)
  if (!key) return null
  return raw ? storage.getItemRaw(key) : storage.getItem(key)
}

function bookStorageSource() {
  return {
    prefix: '/notes/Sách',
    async keys() {
      return [...(await getBookAssetKeyMap()).keys()]
    },
    async getItem(path: string) {
      const value = await getBookAsset(path)
      if (typeof value === 'string') return value
      if (value instanceof Uint8Array) return new TextDecoder().decode(value)
      if (value instanceof ArrayBuffer) return new TextDecoder().decode(value)
      if (value == null) throw new Error(`Book asset not found: ${path}`)
      return String(value)
    },
    async getItemRaw(path: string) {
      return getBookAsset(path, true)
    },
  }
}

const MAX_ENTRIES = 8
const MAX_BYTES = 64 * 1024 * 1024
type BookSearchIndex = {
  stamp: string
  text: string
  normalizedText: string
  estimatedBytes: number
}
const bookSearchCache = new Map<string, BookSearchIndex>()
const bookSearchBuilds = new Map<string, { stamp: string; promise: Promise<BookSearchIndex | null> }>()
let bookSearchCacheBytes = 0

const bookContent = comarkContent('books', {
  source: import.meta.dev ? fs('./content/Sách', { prefix: '/notes/Sách' }) : bookStorageSource(),
  markdown: { plugins: createMarkdownPlugins() },
  plugins: [media(), pdf({ prefix: 'notes/Sách', assets: bookAssetName })],
})

function decodePath(value: string) {
  let path = value
  for (let i = 0; i < value.length && path.includes('%'); i++) {
    try {
      const decoded = decodeURIComponent(path)
      if (decoded === path) break
      path = decoded
    } catch {
      break
    }
  }
  if (/%(?:2e|2f|5c|00)/i.test(path)) return null
  return path
}

function normalizeBookPath(value: string) {
  const path = decodePath(value)
  const normalized = path?.normalize('NFC')
  if (!normalized?.startsWith('/notes/Sách/')) return null
  const parts = normalized.split('/')
  if (parts.slice(1).some((part) => !part || part === '.' || part === '..' || /[\\\0]/.test(part)))
    return null
  if (parts.length !== 5) return null
  return normalized.replace(/\.md$/i, '')
}

function isBookPathRequest(value: string) {
  try {
    return decodeURIComponent(value).normalize('NFC').startsWith('/notes/Sách/')
  } catch {
    return value.normalize('NFC').startsWith('/notes/Sách/')
  }
}

function bookContentKey(path: string) {
  return `books/${path.slice('/notes/Sách/'.length)}.md`
}

function bookFilePath(path: string) {
  const relativePath = path.slice('/notes/Sách/'.length).replace(/\.md$/i, '')
  if (!import.meta.dev) return `${relativePath}.md`
  const filePath = resolve(booksDirectory, ...relativePath.split('/')) + '.md'
  const fromRoot = relative(booksDirectory, filePath)
  if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`)) return null
  return filePath
}

async function bookFileStat(path: string): Promise<{ stamp: string } | null> {
  const filePath = bookFilePath(path)
  if (!filePath) return null
  if (import.meta.dev) {
    try {
      const info = await stat(filePath)
      return info.isFile() ? { stamp: `${info.mtimeMs}:${info.size}` } : null
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw err
    }
  }
  const keyMap = await getBookAssetKeyMap()
  return keyMap.has(normalizeAssetPath(filePath)) ? { stamp: 'production' } : null
}

function textFromNodes(nodes: unknown): string {
  if (typeof nodes === 'string') return nodes
  if (!Array.isArray(nodes)) return ''
  return (nodes as unknown[])
    .map((node) => {
      if (typeof node === 'string') return node
      if (!Array.isArray(node)) return ''
      return textFromNodes(node.slice(2))
    })
    .filter(Boolean)
    .join(' ')
}

function removeBookSearchIndex(path: string) {
  const cached = bookSearchCache.get(path)
  if (!cached) return
  bookSearchCache.delete(path)
  bookSearchCacheBytes -= cached.estimatedBytes
}

function cacheBookSearchIndex(path: string, index: BookSearchIndex) {
  if (index.estimatedBytes > MAX_BYTES) return

  removeBookSearchIndex(path)
  bookSearchCache.set(path, index)
  bookSearchCacheBytes += index.estimatedBytes
  while (bookSearchCache.size > MAX_ENTRIES || bookSearchCacheBytes > MAX_BYTES) {
    const oldestPath = bookSearchCache.keys().next().value
    if (oldestPath === undefined || oldestPath === path) break
    removeBookSearchIndex(oldestPath)
  }
}

async function getOrBuildBookSearchIndex(
  path: string,
  stamp: string,
): Promise<BookSearchIndex | null> {
  const cached = bookSearchCache.get(path)
  if (cached?.stamp === stamp) {
    bookSearchCache.delete(path)
    bookSearchCache.set(path, cached)
    return cached
  }
  if (cached) removeBookSearchIndex(path)

  const pending = bookSearchBuilds.get(path)
  if (pending) {
    const index = await pending.promise
    if (pending.stamp === stamp) return index
    return getOrBuildBookSearchIndex(path, stamp)
  }

  const promise = (async () => {
    const page = await bookContent.get(bookContentKey(path), { fresh: true })
    if (!page) return null
    const text = textFromNodes(page.nodes)
    const normalizedText = normalizeSearchText(text)
    const index = {
      stamp,
      text,
      normalizedText,
      // Approximate both strings at two bytes per UTF-16 code unit; this excludes object overhead.
      estimatedBytes: (text.length + normalizedText.length) * 2,
    }
    cacheBookSearchIndex(path, index)
    return index
  })()
  bookSearchBuilds.set(path, { stamp, promise })
  try {
    return await promise
  } finally {
    if (bookSearchBuilds.get(path)?.promise === promise) bookSearchBuilds.delete(path)
  }
}

function normalizeSearchText(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

async function listLocalBooks() {
  const entries = await readdir(booksDirectory, { withFileTypes: true })
  entries.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
  const books: { title: string; category: string; path: string }[] = []
  for (const entry of entries) {
    if (entry.isFile() && /\.md$/i.test(entry.name)) {
      console.warn(`[books] bỏ qua sách không có nhóm: content/Sách/${entry.name}`)
    }
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const category = entry.name.normalize('NFC')
    const files = await readdir(resolve(booksDirectory, entry.name), { withFileTypes: true })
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
        category,
        path: `/notes/Sách/${category}/${file.name.replace(/\.md$/i, '').normalize('NFC')}`,
      })
    }
  }
  return books.sort(
    (a, b) =>
      a.category.localeCompare(b.category, 'vi', { numeric: true }) ||
      a.title.localeCompare(b.title, 'vi', { numeric: true }),
  )
}

export const content = comarkContent({
  source: withSnapshot(
    fs('./content', { prefix: '/notes', exclude: ['Sách/**'] }),
    () =>
      import('nitropack/runtime').then(({ useStorage }) =>
        useStorage('assets:comark').getItem('default/snapshot.json'),
      ),
    () =>
      import('nitropack/runtime').then(({ useStorage }) =>
        useStorage('assets:comark').getItem('default/manifest.json'),
      ),
  ),
  markdown: {
    plugins: createMarkdownPlugins(),
  },
  plugins: [
    media(),
    sqliteFullTextSearch({ database: sqliteWasm() }),
    pdf({ prefix: 'notes', assets: 'assets:notes-raw' }),
  ],
})

content.addServeHandler('books', async () => {
  try {
    if (import.meta.dev) return Response.json(await listLocalBooks())

    const manifestKey = 'book-manifest.json'
    const manifest = await import('nitropack/runtime').then(({ useStorage }) =>
      useStorage('assets:notes-books-manifest').getItem(manifestKey),
    )
    const books = typeof manifest === 'string' ? JSON.parse(manifest) : manifest
    if (!Array.isArray(books)) {
      throw new Error(`Missing or invalid assets:notes-books-manifest:${manifestKey}`)
    }
    if (books.length === 0) {
      console.warn(
        `[books] production manifest is empty; tried assets:notes-books-manifest:${manifestKey}`,
      )
    }
    return Response.json(books)
  } catch (err) {
    if (import.meta.dev && (err as NodeJS.ErrnoException).code === 'ENOENT')
      return Response.json([])
    if (!import.meta.dev) {
      console.warn(
        '[books] production manifest unavailable at assets:notes-books-manifest:book-manifest.json',
        err,
      )
      return Response.json(
        { message: 'Book manifest is missing or invalid in the production bundle' },
        { status: 500 },
      )
    }
    console.error('[books] listing failed:', err)
    return Response.json({ message: 'Book listing failed' }, { status: 500 })
  }
})

content.addServeHandler('book-page', async (request) => {
  const rawPath = new URL(request.url).searchParams.get('path') ?? ''
  const path = normalizeBookPath(rawPath)
  if (!path) return new Response('Invalid book path', { status: 400 })
  if (!(await bookFileStat(path))) return new Response('Book page not found', { status: 404 })

  const page = await bookContent.get(bookContentKey(path))
  if (!page) return new Response('Book page not found', { status: 404 })
  return Response.json(page)
})

content.addServeHandler('book-search', async (request) => {
  const url = new URL(request.url)
  const path = normalizeBookPath(url.searchParams.get('path') ?? '')
  const query = url.searchParams.get('q')?.trim() ?? ''
  if (!path) return new Response('Invalid book path', { status: 400 })
  if (!query) return Response.json([])

  const info = await bookFileStat(path)
  if (!info) return new Response('Book page not found', { status: 404 })
  const cached = await getOrBuildBookSearchIndex(path, info.stamp)
  if (!cached) return new Response('Book page not found', { status: 404 })

  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (!terms.every((term) => cached.normalizedText.includes(term))) return Response.json([])

  const matchAt = cached.normalizedText.indexOf(terms[0])
  const start = matchAt < 0 ? 0 : Math.max(0, matchAt - 100)
  const snippet = cached.text.slice(start, start + 320)
  const title =
    path
      .split('/')
      .at(-1)
      ?.replace(/^\d+\.(?=\D)\s*/, '') ?? 'Sách'
  return Response.json([
    {
      id: path,
      title,
      snippets: { content: snippet },
    },
  ])
})

content.addServeHandler('book-media', async (request) => {
  const key = decodePath(new URL(request.url).searchParams.get('path') ?? '')?.normalize('NFC')
  const parts = key?.split('/') ?? []
  if (
    !key ||
    parts[0] !== 'books' ||
    parts.length < 3 ||
    parts.some((part) => !part || part === '.' || part === '..' || /[\\\0]/.test(part))
  ) {
    return new Response('Invalid book media path', { status: 400 })
  }

  await bookContent.init()
  const item = bookContent.stat(key)
  if (!item || item.meta.kind !== 'media')
    return new Response('Book media not found', { status: 404 })
  const bytes = import.meta.dev
    ? await bookContent.media.get(key)
    : await getBookAsset(parts.slice(1).join('/'), true)
  if (bytes == null) return new Response('Book media not found', { status: 404 })
  return new Response(bytes as BodyInit, {
    headers: { 'content-type': item.meta.type },
  })
})

// GET /api/content/pdf?path=/notes/...   (add &debug=1 to see how the raw markdown was looked up)
content.addServeHandler('pdf', async (request) => {
  const url = new URL(request.url)
  const rawPath = url.searchParams.get('path') ?? ''
  const bookPath = normalizeBookPath(rawPath)
  if (isBookPathRequest(rawPath) && !bookPath)
    return new Response('Invalid book path', { status: 400 })
  const instance = bookPath ? bookContent : content
  const path = bookPath ? bookContentKey(bookPath) : rawPath
  try {
    // On a cold serverless start this route can be the first thing to touch `content`; plugin
    // methods such as content.pdf only exist once the instance is initialised.
    await instance.init()
    if (typeof instance.pdf !== 'function') {
      return new Response(
        'PDF plugin is not registered: add pdf({ ... }) to the plugins list in content.ts',
        {
          status: 500,
        },
      )
    }
    if (url.searchParams.has('debug')) return Response.json(await instance.pdfDebug(path))

    const out = await instance.pdf(path)
    if (!out) {
      return new Response(
        `PDF: raw markdown not found for "${path}". Open the same URL with &debug=1`,
        {
          status: 404,
        },
      )
    }
    return new Response(out.bytes as BodyInit, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="note.pdf"; filename*=UTF-8''${encodeURIComponent(out.title)}.pdf`,
      },
    })
  } catch (err) {
    console.error('[pdf] render failed:', err)
    return new Response(`PDF render failed: ${err instanceof Error ? err.message : String(err)}`, {
      status: 500,
    })
  }
})
