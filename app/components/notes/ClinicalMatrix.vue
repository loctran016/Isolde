<script setup lang="ts">
/**
 * ClinicalMatrix: renders the YAML of a ```matrix code block.
 *
 * The layout copies the Claude HTML exports exactly: a CSS grid with fixed first column,
 * equal flexible columns, a min-width, and a horizontal scroll that the reader drives
 * (scrollbar hidden). There is no responsive re-layout: it is always a matrix.
 *
 * Nothing is added behind your back: filters only appear when the YAML lists them in
 * `filters: [display, group, course]`. A block is either one matrix (columns + rows at the
 * top level) or several matrices behind clickable tab boxes (`tabs: [...]`). A matrix (or a
 * tab) can also be split into sibling sections with `sections: [...]`, each with its own
 * `title`, `columns` and `rows`.
 */
import { computed, reactive, ref } from 'vue'
import { parse as parseYaml } from 'yaml'

const props = defineProps<{ source: string }>()

/* ------------------------------------------------------------------ types */
type Course = 'a' | 'c' | 'n' | 'x'
type FilterKey = 'display' | 'group' | 'course'
interface Item {
  text: string
  kind?: string
  course?: Course
  flag: boolean
}
interface Cell {
  items: Item[]
  na?: string
}
interface Col {
  id: string
  label: string
  sub?: string
  dot?: string
  highlight: boolean
}
interface Row {
  name: string
  sub?: string
  dot?: string
  course?: Course
  group?: string
  cells: Record<string, Cell>
}
interface IntroBox {
  label: string
  sub?: string
  highlight: boolean
}
interface Block {
  title?: string
  columns: Col[]
  rows: Row[]
}
interface Tab {
  label?: string
  sub?: string
  caption?: string
  min?: number
  blocks: Block[]
}
interface Model {
  title?: string
  note?: string
  intro: IntroBox[]
  filters: FilterKey[]
  groupLabel: string
  kindLabels: Record<string, string>
  courseLabels: Record<Course, string>
  legend?: Course[]
  columnStyle: 'box' | 'plain'
  cellStyle: 'outline' | 'fill'
  head: number
  defaultTab: number
  tabs: Tab[]
  warnings: string[]
}

/* ------------------------------------------------------------- normalizing */
const COURSE_ALIAS: Record<string, Course> = {
  a: 'a',
  acute: 'a',
  cap: 'a',
  cấp: 'a',
  c: 'c',
  chronic: 'c',
  man: 'c',
  mạn: 'c',
  n: 'n',
  unclear: 'n',
  x: 'x',
  none: 'x',
}
const asCourse = (v: unknown): Course | undefined =>
  v == null ? undefined : COURSE_ALIAS[String(v).trim().toLowerCase()]

const DEFAULT_KINDS: Record<string, string> = { LS: 'Lâm sàng', CLS: 'Cận lâm sàng' }
// legend text (can be overridden with `courseLabels`)
const DEFAULT_LEGEND: Record<Course, string> = {
  a: 'Cấp',
  c: 'Mạn',
  n: 'Chưa nói rõ',
  x: 'Không liên quan',
}
// short text under a row name
const COURSE_SHORT: Record<Course, string> = { a: 'Cấp', c: 'Mạn', n: 'Chưa rõ', x: '' }

const asText = (v: unknown) => (v == null ? '' : String(v).trim())
const asNum = (v: unknown, d: number) =>
  Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d

function toItem(raw: unknown): Item | null {
  let text = ''
  let kind: string | undefined
  let course: Course | undefined
  let flag = false
  if (raw != null && typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>
    text = asText(o.t ?? o.text)
    kind = asText(o.k ?? o.kind).toUpperCase() || undefined
    course = asCourse(o.c ?? o.course)
    flag = o.u === true || o.unverified === true
  } else if (typeof raw === 'string' || typeof raw === 'number') {
    text = asText(raw)
  }
  if (!text) return null
  // a trailing "*" means "not in the source books, needs checking"
  if (/\*\s*$/.test(text)) {
    flag = true
    text = text.replace(/\s*\*\s*$/, '')
  }
  return { text, kind, course, flag }
}

function toCell(raw: unknown): Cell {
  if (typeof raw === 'string') return { items: [], na: raw.trim() }
  if (Array.isArray(raw)) return { items: raw.map(toItem).filter((x): x is Item => !!x) }
  return { items: [] }
}

function parseBlock(t: any, warnings: string[]): Block {
  const columns: Col[] = (Array.isArray(t?.columns) ? t.columns : []).map((c: any, i: number) => {
    const o = typeof c === 'string' ? { label: c } : (c ?? {})
    return {
      id: asText(o.id) || String(i),
      label: asText(o.label ?? o.name) || `Cột ${i + 1}`,
      sub: asText(o.sub) || undefined,
      dot: asText(o.dot) || undefined,
      highlight: o.highlight === true,
    }
  })
  if (!columns.length) throw new Error('Thiếu `columns`.')
  const colIds = new Set(columns.map((c) => c.id))

  const rows: Row[] = (Array.isArray(t?.rows) ? t.rows : []).map((r: any, ri: number) => {
    const o = r ?? {}
    const cells: Record<string, Cell> = {}
    if (Array.isArray(o.cells)) {
      columns.forEach((c, i) => (cells[c.id] = toCell(o.cells[i])))
    } else {
      const keyed = (o.cells ?? {}) as Record<string, unknown>
      for (const k of Object.keys(keyed)) {
        if (!colIds.has(k))
          warnings.push(
            `Hàng "${asText(o.name)}": ô "${k}" không khớp cột nào (id cột: ${[...colIds].join(', ')}).`,
          )
      }
      columns.forEach((c) => (cells[c.id] = toCell(keyed[c.id])))
    }
    return {
      name: asText(o.name) || `Hàng ${ri + 1}`,
      sub: asText(o.sub) || undefined,
      dot: asText(o.dot) || undefined,
      course: asCourse(o.course),
      group: asText(o.group) || undefined,
      cells,
    }
  })
  if (!rows.length) throw new Error('Thiếu `rows`.')

  return { title: asText(t.title) || undefined, columns, rows }
}

function parseTab(t: any, warnings: string[]): Tab {
  const hasSections = Array.isArray(t?.sections) && t.sections.length > 0
  const raw: any[] = hasSections ? t.sections : [t]
  return {
    label: asText(t.label) || undefined,
    sub: asText(t.sub) || undefined,
    caption: asText(t.caption) || undefined,
    min: t.layout?.min ? asNum(t.layout.min, 0) || undefined : undefined,
    blocks: raw.map((b) => {
      const blk = parseBlock(b, warnings)
      // without `sections` the block is the tab itself: its `title` belongs to the page, not to a section
      return hasSections ? blk : { ...blk, title: undefined }
    }),
  }
}

function normalize(src: string): Model {
  const doc = parseYaml(src) as Record<string, any> | null
  if (!doc || typeof doc !== 'object')
    throw new Error('Nội dung ma trận trống hoặc không phải YAML.')
  const warnings: string[] = []

  const rawTabs: any[] | null = Array.isArray(doc.tabs) && doc.tabs.length ? doc.tabs : null
  const tabs = (rawTabs ?? [doc]).map((t) => parseTab(t, warnings))

  const head = asNum(doc.layout?.head, 96)
  const topMin = doc.layout?.min ? asNum(doc.layout.min, 0) || undefined : undefined
  tabs.forEach(
    (t) =>
      (t.min = t.min ?? topMin ?? head + Math.max(...t.blocks.map((b) => b.columns.length)) * 150),
  )
  const defaultTab = rawTabs
    ? Math.max(
        0,
        rawTabs.findIndex((t) => t?.default === true),
      )
    : 0

  const courseLabels = { ...DEFAULT_LEGEND }
  for (const [k, v] of Object.entries((doc.courseLabels ?? {}) as Record<string, unknown>)) {
    const c = asCourse(k)
    if (c) courseLabels[c] = asText(v)
  }

  const filters: FilterKey[] = []
  for (const f of Array.isArray(doc.filters) ? doc.filters : []) {
    if (f === 'display' || f === 'group' || f === 'course') filters.push(f)
    else warnings.push(`Bộ lọc "${f}" không tồn tại (dùng: display, group, course).`)
  }

  const intro: IntroBox[] = (Array.isArray(doc.intro) ? doc.intro : []).map((b: any) => ({
    label: asText(b?.label),
    sub: asText(b?.sub) || undefined,
    highlight: b?.highlight === true,
  }))

  const legend = Array.isArray(doc.legend)
    ? (doc.legend.map(asCourse).filter(Boolean) as Course[])
    : undefined

  return {
    title: asText(doc.title) || undefined,
    // `note: false` switches off the automatic "* ..." footnote
    note: doc.note === false ? '' : asText(doc.note) || undefined,
    intro,
    filters,
    groupLabel: asText(doc.groupLabel) || 'Nhóm',
    kindLabels: { ...DEFAULT_KINDS, ...(doc.kinds ?? {}) },
    courseLabels,
    legend,
    columnStyle: doc.columnStyle === 'box' ? 'box' : 'plain',
    cellStyle: doc.cellStyle === 'fill' ? 'fill' : 'outline',
    head,
    defaultTab,
    tabs,
    warnings,
  }
}

const parsed = computed<{ model?: Model; error?: string }>(() => {
  try {
    return { model: normalize(props.source) }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
})
const model = computed(() => parsed.value.model)

/* -------------------------------------------------------------------- tabs */
const active = ref(model.value?.defaultTab ?? 0)
// the matrix currently shown (filters stay as the reader set them when switching tabs)
const view = computed<Tab | undefined>(
  () => model.value?.tabs[active.value] ?? model.value?.tabs[0],
)

const viewRows = computed(() => view.value?.blocks.flatMap((b) => b.rows) ?? [])

/* ----------------------------------------------------------------- filters */
const state = reactive({ display: 'all', group: 'all', course: 'all' })

const kinds = computed(() => {
  const set = new Set<string>()
  viewRows.value.forEach((r) =>
    Object.values(r.cells).forEach((c) => c.items.forEach((i) => i.kind && set.add(i.kind))),
  )
  return [...set]
})
const groups = computed(
  () => [...new Set((viewRows.value ?? []).map((r) => r.group).filter(Boolean))] as string[],
)
const coursesPresent = computed(() => {
  const set = new Set<Course>()
  viewRows.value.forEach((r) => {
    if (r.course) set.add(r.course)
    Object.values(r.cells).forEach((c) => c.items.forEach((i) => i.course && set.add(i.course)))
  })
  return set
})

interface FilterDef {
  key: FilterKey
  label: string
  options: { value: string; label: string }[]
}
const filterDefs = computed<FilterDef[]>(() => {
  const m = model.value
  if (!m) return []
  const defs: FilterDef[] = []
  for (const key of m.filters) {
    if (key === 'display' && kinds.value.length > 1) {
      defs.push({
        key,
        label: 'Hiển thị',
        options: [
          { value: 'all', label: 'Cả hai' },
          ...kinds.value.map((k) => ({ value: k, label: m.kindLabels[k] ?? k })),
        ],
      })
    } else if (key === 'group' && groups.value.length > 1) {
      defs.push({
        key,
        label: m.groupLabel,
        options: [
          { value: 'all', label: 'Tất cả' },
          ...groups.value.map((g) => ({ value: g, label: g })),
        ],
      })
    } else if (key === 'course') {
      defs.push({
        key,
        label: 'Bệnh cảnh',
        options: [
          { value: 'all', label: 'Tất cả' },
          ...(['a', 'c'] as Course[])
            .filter((c) => coursesPresent.value.has(c))
            .map((c) => ({ value: c, label: COURSE_SHORT[c] })),
        ],
      })
    }
  }
  return defs
})

const showTags = computed(() => state.display === 'all' && kinds.value.length > 1)

/* ------------------------------------------------------------ view helpers */
interface CellView {
  col: Col
  items: (Item & { dim: boolean })[]
  na?: string
}
interface RowView {
  key: string
  row: Row
  cells: CellView[]
}
interface Section {
  group?: string
  rows: RowView[]
}

interface BlockView {
  title?: string
  columns: Col[]
  sections: Section[]
}

const blockViews = computed<BlockView[]>(() => {
  const m = model.value
  const v = view.value
  if (!m || !v) return []
  return v.blocks.map((b) => {
    const out: Section[] = []
    b.rows.forEach((row, idx) => {
      if (m.filters.includes('group') && state.group !== 'all' && row.group !== state.group) return
      const rv: RowView = {
        key: `r${idx}`,
        row,
        cells: b.columns.map((col) => {
          const cell = row.cells[col.id] ?? { items: [] }
          const items = cell.items
            .filter(
              (i) =>
                state.display === 'all' ||
                !m.filters.includes('display') ||
                i.kind === state.display ||
                !i.kind,
            )
            .map((i) => ({
              ...i,
              dim:
                m.filters.includes('course') &&
                state.course !== 'all' &&
                (i.course ?? row.course ?? 'n') !== state.course,
            }))
          return { col, items, na: items.length ? undefined : cell.na }
        }),
      }
      const last = out[out.length - 1]
      if (last && last.group === row.group) last.rows.push(rv)
      else out.push({ group: row.group, rows: [rv] })
    })
    return { title: b.title, columns: b.columns, sections: out }
  })
})

const legend = computed(() => {
  const m = model.value
  if (!m) return []
  // `legend: [a, c, n, x]` pins the entries; otherwise show the ones present in the shown matrix
  const list =
    m.legend ?? (['a', 'c', 'n', 'x'] as Course[]).filter((c) => coursesPresent.value.has(c))
  return list.map((c) => ({ course: c, label: m.courseLabels[c] }))
})
const hasFlag = computed(
  () =>
    !!viewRows.value.some((r) => Object.values(r.cells).some((c) => c.items.some((i) => i.flag))),
)
const noteText = computed(
  () => model.value?.note ?? (hasFlag.value ? 'Dấu * là chưa có trong sách, cần kiểm chứng.' : ''),
)

const PALETTE: Record<string, string> = {
  green: 'var(--cm-green)',
  red: 'var(--cm-red)',
  gray: 'var(--cm-gray)',
  grey: 'var(--cm-gray)',
  amber: 'var(--cm-amber)',
  blue: 'var(--cm-blue)',
}
const dotColor = (v?: string) => (v ? (PALETTE[v.toLowerCase()] ?? v) : undefined)
const courseVar = (c?: Course) => `var(--cm-course-${c ?? 'n'})`

const warn = computed(() => (import.meta.dev ? (model.value?.warnings ?? []) : []))
</script>

<template>
  <div
    class="cm not-prose"
    :style="
      model && view ? { '--cm-head': model.head + 'px', '--cm-min': view.min + 'px' } : undefined
    "
  >
    <div v-if="parsed.error" class="cm-error" role="alert">
      <strong>Không đọc được ma trận.</strong> {{ parsed.error }}
    </div>

    <template v-else-if="model && view">
      <div v-if="model.title" class="cm-title">{{ model.title }}</div>

      <div v-if="warn.length" class="cm-error">
        <div v-for="w in warn" :key="w">{{ w }}</div>
      </div>

      <div v-if="model.intro.length || model.tabs.length > 1" class="cm-intro">
        <div
          v-for="b in model.intro"
          :key="b.label"
          class="cm-intro-box"
          :class="{ 'is-hl': b.highlight }"
        >
          <div class="cm-intro-label">{{ b.label }}</div>
          <div v-if="b.sub" class="cm-intro-sub">{{ b.sub }}</div>
        </div>
        <template v-if="model.tabs.length > 1">
          <div
            v-for="(t, i) in model.tabs"
            :key="i"
            class="cm-intro-box cm-tab"
            :class="{ 'is-hl': i === active }"
            role="button"
            tabindex="0"
            :aria-pressed="i === active"
            @click="active = i"
            @keydown.enter.prevent="active = i"
            @keydown.space.prevent="active = i"
          >
            <div class="cm-intro-label">{{ t.label }}</div>
            <div v-if="t.sub" class="cm-intro-sub">{{ t.sub }}</div>
          </div>
        </template>
      </div>

      <div
        v-for="f in filterDefs"
        :key="f.key"
        class="cm-filter"
        role="group"
        :aria-label="f.label"
      >
        <span class="cm-filter-label">{{ f.label }}:</span>
        <button
          v-for="o in f.options"
          :key="o.value"
          type="button"
          class="cm-chip"
          :class="{ 'is-on': state[f.key] === o.value }"
          :aria-pressed="state[f.key] === o.value"
          @click="state[f.key] = o.value"
        >
          {{ o.label }}
        </button>
      </div>

      <div
        class="cm-scroll overflow-x-scroll scrollbar-none"
        role="region"
        :aria-label="model.title || 'Ma trận'"
        tabindex="0"
      >
        <div class="cm-blocks">
          <template v-for="(b, bi) in blockViews" :key="bi">
            <template v-if="b.sections.length">
              <div v-if="b.title" class="cm-block-title">{{ b.title }}</div>
              <div
                class="cm-grid"
                :class="[`cm-cols-${model.columnStyle}`, `cm-cells-${model.cellStyle}`]"
                :style="{ '--cm-cols': b.columns.length }"
              >
                <div aria-hidden="true" />
                <div
                  v-for="c in b.columns"
                  :key="c.id"
                  class="cm-colhead"
                  :class="{ 'is-hl': c.highlight }"
                >
                  <span class="cm-colname">
                    <i v-if="c.dot" class="cm-dot" :style="{ background: dotColor(c.dot) }" />
                    {{ c.label }}
                  </span>
                  <span v-if="c.sub" class="cm-colsub">{{ c.sub }}</span>
                </div>

                <template v-for="(s, si) in b.sections" :key="si">
                  <div v-if="s.group" class="cm-group">{{ s.group }}</div>

                  <template v-for="r in s.rows" :key="r.key">
                    <div class="cm-rowhead">
                      <span class="cm-rowname" :class="{ 'is-lg': r.row.sub || r.row.course }">
                        <i
                          v-if="r.row.dot"
                          class="cm-dot cm-dot--inline"
                          :style="{ background: dotColor(r.row.dot) }"
                        />{{ r.row.name }}
                      </span>
                      <span v-if="r.row.sub" class="cm-rowsub">{{ r.row.sub }}</span>
                      <span
                        v-if="r.row.course && COURSE_SHORT[r.row.course]"
                        class="cm-rowsub cm-rowcourse"
                      >
                        <i class="cm-dot" :style="{ background: courseVar(r.row.course) }" />{{
                          COURSE_SHORT[r.row.course]
                        }}
                      </span>
                    </div>

                    <div
                      v-for="c in r.cells"
                      :key="c.col.id"
                      class="cm-cell"
                      :class="{
                        'cm-cell--na': !c.items.length && c.na !== undefined && c.na !== '',
                      }"
                    >
                      <template v-if="c.items.length">
                        <div
                          v-for="(it, ii) in c.items"
                          :key="ii"
                          class="cm-item"
                          :class="{ 'is-dim': it.dim, 'is-x': it.course === 'x' }"
                        >
                          <i
                            v-if="it.course"
                            class="cm-dot cm-dot--item"
                            :class="{ 'is-hollow': it.course === 'x' }"
                            :style="{ '--c': courseVar(it.course) }"
                          />
                          <span class="cm-text">
                            <span v-if="showTags && it.kind" class="cm-tag">{{ it.kind }}</span
                            >{{ it.text
                            }}<sup
                              v-if="it.flag"
                              class="cm-flag"
                              title="Chưa có trong sách, cần kiểm chứng"
                              >*</sup
                            >
                          </span>
                        </div>
                      </template>
                      <template v-else-if="c.na">{{ c.na }}</template>
                      <span v-else class="cm-empty">—</span>
                    </div>
                  </template>
                </template>
              </div>
            </template>
          </template>
        </div>
      </div>

      <div v-if="legend.length" class="cm-legend">
        <span v-for="l in legend" :key="l.course" class="cm-legend-item">
          <i
            class="cm-dot"
            :class="{ 'is-hollow': l.course === 'x' }"
            :style="{ '--c': courseVar(l.course) }"
          />{{ l.label }}
        </span>
        <span v-if="noteText">{{ noteText }}</span>
      </div>
      <p v-else-if="noteText" class="cm-note">{{ noteText }}</p>
      <p v-if="view.caption" class="cm-caption">{{ view.caption }}</p>
    </template>
  </div>
</template>

<style>
/* All sizes come from the original Claude exports (12px base). Change --cm-fs to scale everything. */
.cm {
  --cm-fs: 12px;
  --cm-bg: #fff7ed;
  --cm-tint: #7c3aed;
  --cm-line: color-mix(in srgb, currentColor 22%, transparent);
  --cm-line-strong: color-mix(in srgb, currentColor 38%, transparent);
  --cm-muted: color-mix(in srgb, currentColor 58%, transparent);
  --cm-second: color-mix(in srgb, currentColor 72%, transparent);
  --cm-neutral: color-mix(in srgb, var(--cm-bg) 92%, currentColor);
  --cm-surface: color-mix(in srgb, var(--cm-bg) 96%, var(--cm-tint));
  --cm-accent-bg: color-mix(in srgb, var(--cm-bg) 86%, #0ea5e9);
  --cm-accent-fg: color-mix(in srgb, #0369a1 85%, currentColor);
  --cm-green: #639922;
  --cm-red: #e24b4a;
  --cm-gray: #878787;
  --cm-amber: #d97706;
  --cm-blue: #2563eb;
  --cm-course-a: #d85a30;
  --cm-course-c: #7f77dd;
  --cm-course-n: #878787;
  --cm-course-x: #878787;
  margin: 1.5rem 0;
  font-size: var(--cm-fs);
  line-height: 1.4;
}
.dark .cm {
  --cm-bg: #0f172a;
  --cm-tint: #a78bfa;
  --cm-accent-fg: color-mix(in srgb, #7dd3fc 85%, currentColor);
  --cm-amber: #fbbf24;
  --cm-blue: #60a5fa;
}
.cm-title {
  font-weight: 700;
  font-size: 1.2em;
  margin-bottom: 0.75rem;
}
.cm-error {
  border: 1px solid #f59e0b;
  background: color-mix(in srgb, var(--cm-bg) 85%, #f59e0b);
  border-radius: 0.5rem;
  padding: 0.6rem 0.8rem;
  margin-bottom: 0.75rem;
}

/* ---- intro boxes (like the three boxes above the organ x mechanism matrix) ---- */
.cm-intro {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px;
  margin: 0 0 12px;
}
.cm-intro-box {
  background: var(--cm-neutral);
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 10px 12px;
}
.cm-intro-box.is-hl {
  background: var(--cm-accent-bg);
  border-color: color-mix(in srgb, #0ea5e9 45%, transparent);
}
.cm-intro-label {
  font-size: 1.083em;
  font-weight: 500;
}
.cm-intro-sub {
  color: var(--cm-second);
}

/* ---- filters ---- */
.cm-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
}
.cm-filter:last-of-type {
  margin-bottom: 12px;
}
.cm-filter-label {
  min-width: 64px;
  font-size: 1.083em;
  color: var(--cm-second);
}
.cm-chip {
  padding: 4px 12px;
  font: inherit;
  font-size: 1.083em;
  color: inherit;
  white-space: nowrap;
  background: transparent;
  border: 1px solid var(--cm-line);
  border-radius: 8px;
  cursor: pointer;
}
.cm-chip:hover {
  border-color: var(--cm-line-strong);
}
.cm-chip.is-on {
  background: color-mix(in srgb, var(--cm-bg) 82%, currentColor);
  border-color: var(--cm-line-strong);
}
.cm-chip:focus-visible,
.cm-scroll:focus-visible {
  outline: 2px solid var(--cm-tint);
  outline-offset: 2px;
}

/* ---- the matrix: the reader scrolls sideways, scrollbar hidden ---- */
.cm-scroll {
  overflow-x: scroll;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.cm-scroll::-webkit-scrollbar {
  display: none;
}
.cm-blocks {
  min-width: var(--cm-min);
}
.cm-block-title {
  margin: 14px 0 6px;
  padding: 4px 10px;
  border-radius: 8px;
  font-weight: 500;
  color: var(--cm-accent-fg);
  background: var(--cm-accent-bg);
}
.cm-block-title:first-child {
  margin-top: 0;
}
.cm-grid {
  display: grid;
  grid-template-columns: var(--cm-head) repeat(var(--cm-cols), minmax(0, 1fr));
  gap: 6px;
}

/* column headers */
.cm-colname {
  display: flex;
  align-items: center;
  gap: 5px;
}
.cm-cols-plain .cm-colhead {
  padding: 4px 8px;
  font-weight: 500;
  color: var(--cm-second);
}
.cm-cols-box .cm-colhead {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--cm-neutral);
}
.cm-cols-box .cm-colhead.is-hl {
  background: var(--cm-accent-bg);
}
.cm-cols-box .cm-colname {
  font-size: 1.167em;
  font-weight: 500;
}
.cm-colsub {
  display: block;
  font-size: 0.917em;
  color: var(--cm-second);
}

/* group band */
.cm-group {
  grid-column: 1 / -1;
  margin-top: 6px;
  padding: 4px 10px;
  border-radius: 8px;
  font-weight: 500;
  color: var(--cm-accent-fg);
  background: var(--cm-accent-bg);
}

/* row headers */
.cm-rowhead {
  padding: 8px 6px;
}
.cm-rowname {
  display: block;
  font-weight: 500;
  line-height: 1.3;
}
.cm-rowname.is-lg {
  font-size: 1.083em;
}
.cm-rowsub {
  display: block;
  font-size: 0.917em;
  color: var(--cm-muted);
}
.cm-rowcourse {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  color: var(--cm-second);
}

/* cells */
.cm-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--cm-line);
  border-radius: 8px;
  background: var(--cm-surface);
}
.cm-cells-fill .cm-cell {
  padding: 8px;
  border-color: transparent;
  background: var(--cm-neutral);
}
.cm-cell.cm-cell--na {
  justify-content: center;
  font-size: 0.917em;
  color: var(--cm-muted);
  background: transparent;
  border: 1px dashed var(--cm-line-strong);
}
.cm-empty {
  color: var(--cm-muted);
}
.cm-item {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  overflow-wrap: anywhere;
  transition: opacity 0.15s;
}
.cm-item.is-x {
  color: var(--cm-muted);
}
.cm-item.is-dim {
  opacity: 0.2;
}
.cm-text {
  min-width: 0;
}
.cm-tag {
  display: inline-block;
  margin-right: 5px;
  padding: 0 4px;
  font-size: 0.833em;
  color: var(--cm-muted);
  border: 1px solid var(--cm-line-strong);
  border-radius: 4px;
}
.cm-flag {
  margin-left: 1px;
  font-weight: 700;
  color: var(--cm-amber);
  cursor: help;
}

/* dots */
.cm-dot {
  display: inline-block;
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  box-sizing: border-box;
  background: var(--c, currentColor);
}
.cm-dot--inline {
  margin-right: 5px;
}
.cm-dot--item {
  margin-top: 3px;
}
.cm-dot.is-hollow {
  background: transparent;
  border: 1.5px solid var(--c);
}

/* legend + note */
.cm-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin-top: 12px;
  color: var(--cm-second);
}
.cm-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.cm-note {
  margin: 12px 0 0;
  color: var(--cm-muted);
}
.cm-caption {
  margin: 10px 0 0;
  line-height: 1.5;
  color: var(--cm-muted);
}
.cm-tab {
  cursor: pointer;
}
.cm-tab:focus-visible {
  outline: 2px solid var(--cm-tint);
  outline-offset: 2px;
}
</style>
