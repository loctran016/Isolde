// server/utils/content.ts
// The snapshot CLI loads this file with plain Node: relative imports need ".ts", no Nuxt auto-imports.
import { createContent, createContentHub } from 'comark-content'
import { defineComarkPlugin } from 'comark'
import type { MarkdownItPlugin } from 'comark'
import toc from 'comark/plugins/toc'
import mermaid from '@comark/plugin-beautiful-mermaid'
import media from 'comark-content/plugins/media'
import fs from 'comark-content/sources/fs'
import { withSnapshot } from 'comark-content/sources/snapshot'
import sqliteWasm from 'comark-content/database/sqlite-wasm'
import sqliteFullTextSearch from 'comark-content/plugins/sqlite-full-text-search'
import markdownItMultiMDTable from 'markdown-it-multimd-table'
import pdf from './pdf-plugin.ts'
import { KINDS, type Kind } from '../../shared/utils/kinds.ts'

const multiMDTablePlugin: MarkdownItPlugin = (md) => {
  // comark 0.11 ships a markdown-exit without md.utils.assign, which this plugin still calls
  const parser = md as any
  if (!parser.utils.assign) parser.utils = { ...parser.utils, assign: Object.assign }
  parser.use(markdownItMultiMDTable, { multiline: true, rowspan: true, headerless: true })
}

const multiMDTable = defineComarkPlugin(() => ({
  name: 'multiMDTable',
  markdownItPlugins: [multiMDTablePlugin],
}))

// One database shared by the three instances, so search ranking is comparable
const database = sqliteWasm()

const snapshotAsset = (file: string) => () =>
  import('nitropack/runtime').then(({ useStorage }) => useStorage('assets:comark').getItem(file))

// Instance names cannot contain "-": "ly-thuyet" -> "ly_thuyet"
function createKind(kind: Kind) {
  const name = kind.replaceAll('-', '_')
  return createContent(name, {
    source: withSnapshot(
      fs(`./content/${kind}`, { prefix: `/notes/${kind}` }),
      snapshotAsset(`${name}/snapshot.json`),
      snapshotAsset(`${name}/manifest.json`),
    ),
    markdown: { plugins: [mermaid(), toc(), multiMDTable()] },
    plugins: [
      media(),
      sqliteFullTextSearch({ database }),
      pdf({ folder: kind, assets: 'assets:notes-raw' }),
    ],
  })
}

export const content = createContentHub(KINDS.map(createKind))
