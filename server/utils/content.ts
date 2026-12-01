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
const booksDirectory = resolve(process.cwd(), 'content', 'Sách')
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
  source: fs('./content/Sách', { prefix: '/notes/Sách' }),
  markdown: { plugins: createMarkdownPlugins() },
  plugins: [media(), pdf({ prefix: 'notes', assets: 'assets:notes-raw' })],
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
  if (!path?.startsWith('/notes/Sách/')) return null
  const parts = path.split('/')
  if (parts.slice(1).some((part) => !part || part === '.' || part === '..' || /[\\\0]/.test(part)))
    return null
  if (parts.length < 5) return null
  return path.replace(/\.md$/i, '')
}

function bookFilePath(path: string) {
  const relativePath = path.slice('/notes/Sách/'.length).replace(/\.md$/i, '')
  const filePath = resolve(booksDirectory, ...relativePath.split('/')) + '.md'
  const fromRoot = relative(booksDirectory, filePath)
  if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`)) return null
  return filePath
}

async function bookFileStat(path: string) {
  const filePath = bookFilePath(path)
  if (!filePath) return null
  try {
    const info = await stat(filePath)
    return info.isFile() ? info : null
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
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
    const page = await bookContent.get(path, { fresh: true })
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

async function findFirstMarkdown(directory: string): Promise<string | undefined> {
  const entries = await readdir(directory, { withFileTypes: true })
  entries.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
  for (const entry of entries) {
    const path = resolve(directory, entry.name)
    if (entry.isFile() && entry.name.endsWith('.md')) return path
    if (entry.isDirectory()) {
      const nested = await findFirstMarkdown(path)
      if (nested) return nested
    }
  }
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
    const entries = await readdir(booksDirectory, { withFileTypes: true })
    entries.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
    const books: { title: string; path: string }[] = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const firstFile = await findFirstMarkdown(resolve(booksDirectory, entry.name))
      if (!firstFile) continue
      const file = relative(booksDirectory, firstFile)
      books.push({
        title: entry.name,
        path: `/notes/Sách/${file.replace(/\.md$/i, '').split(sep).join('/')}`,
      })
    }
    return Response.json(books)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return Response.json([])
    console.error('[books] listing failed:', err)
    return Response.json({ message: 'Book listing failed' }, { status: 500 })
  }
})

content.addServeHandler('book-page', async (request) => {
  const rawPath = new URL(request.url).searchParams.get('path') ?? ''
  const path = normalizeBookPath(rawPath)
  if (!path) return new Response('Invalid book path', { status: 400 })
  if (!(await bookFileStat(path))) return new Response('Book page not found', { status: 404 })

  const page = await bookContent.get(path)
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
  const stamp = `${info.mtimeMs}:${info.size}`
  const cached = await getOrBuildBookSearchIndex(path, stamp)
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
  const key = decodePath(new URL(request.url).searchParams.get('path') ?? '')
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
  const bytes = await bookContent.media.get(key)
  if (bytes == null) return new Response('Book media not found', { status: 404 })
  return new Response(bytes as BodyInit, {
    headers: { 'content-type': item.meta.type },
  })
})

// GET /api/content/pdf?path=/notes/...   (add &debug=1 to see how the raw markdown was looked up)
content.addServeHandler('pdf', async (request) => {
  const url = new URL(request.url)
  const rawPath = url.searchParams.get('path') ?? ''
  const path = normalizeBookPath(rawPath) ?? rawPath
  const bookPath = normalizeBookPath(rawPath)
  if (decodePath(rawPath)?.startsWith('/notes/Sách/') && !bookPath)
    return new Response('Invalid book path', { status: 400 })
  const instance = bookPath ? bookContent : content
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
