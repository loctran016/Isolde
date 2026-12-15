<script setup lang="ts">
/**
 * ClinicalMatrix: one component for every "matrix" note.
 *
 * Input is the YAML text of a ```matrix code block (see PROMPT-xuat-ma-tran.md for the schema).
 * Filters are generated from the data, so the same component covers:
 *   - rows x columns of LS / CLS items          -> "Hiển thị" filter
 *   - rows that belong to a group (mechanism)   -> group filter (label from `groupLabel`)
 *   - acute / chronic marks on rows or items    -> "Bệnh cảnh" filter
 *
 * Layout: CSS grid with a pinned first column on wide containers; on narrow containers
 * (< 720px, measured on the component itself, not the window) every row becomes an
 * accordion card. There is one DOM for both, only the CSS changes.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { parse as parseYaml } from 'yaml'

const props = defineProps<{ source: string }>()

/* ------------------------------------------------------------------ types */
type Course = 'a' | 'c' | 'n' | 'x'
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
interface Model {
  title?: string
  note?: string
  groupLabel: string
  kindLabels: Record<string, string>
  courseLabels: Record<Course, string>
  columns: Col[]
  rows: Row[]
  warnings: string[]
}

/* ------------------------------------------------------------- normalizing */
const COURSE_ALIAS: Record<string, Course> = {
  a: 'a', acute: 'a', cap: 'a', cấp: 'a',
  c: 'c', chronic: 'c', man: 'c', mạn: 'c',
  n: 'n', unclear: 'n',
  x: 'x', none: 'x',
}
const asCourse = (v: unknown): Course | undefined =>
  v == null ? undefined : COURSE_ALIAS[String(v).trim().toLowerCase()]

const DEFAULT_KINDS: Record<string, string> = { LS: 'Lâm sàng', CLS: 'Cận lâm sàng' }
const DEFAULT_COURSES: Record<Course, string> = {
  a: 'Cấp',
  c: 'Mạn',
  n: 'Chưa nói rõ',
  x: 'Không liên quan',
}

const asText = (v: unknown) => (v == null ? '' : String(v).trim())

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

function normalize(src: string): Model {
  const doc = parseYaml(src) as Record<string, any> | null
  if (!doc || typeof doc !== 'object') throw new Error('Nội dung ma trận trống hoặc không phải YAML.')
  const warnings: string[] = []

  const columns: Col[] = (Array.isArray(doc.columns) ? doc.columns : []).map((c: any, i: number) => {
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

  const rows: Row[] = (Array.isArray(doc.rows) ? doc.rows : []).map((r: any, ri: number) => {
    const o = r ?? {}
    const cells: Record<string, Cell> = {}
    if (Array.isArray(o.cells)) {
      // positional form: cells: [ [...], [...], ... ]
      columns.forEach((c, i) => (cells[c.id] = toCell(o.cells[i])))
    } else {
      const keyed = (o.cells ?? {}) as Record<string, unknown>
      for (const k of Object.keys(keyed)) {
        if (!colIds.has(k)) warnings.push(`Hàng "${asText(o.name)}": ô "${k}" không khớp cột nào (id cột: ${[...colIds].join(', ')}).`)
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

  const courseLabels = { ...DEFAULT_COURSES }
  for (const [k, v] of Object.entries((doc.courseLabels ?? {}) as Record<string, unknown>)) {
    const c = asCourse(k)
    if (c) courseLabels[c] = asText(v)
  }

  return {
    title: asText(doc.title) || undefined,
    note: asText(doc.note) || undefined,
    groupLabel: asText(doc.groupLabel) || 'Nhóm',
    kindLabels: { ...DEFAULT_KINDS, ...(doc.kinds ?? {}) },
    courseLabels,
    columns,
    rows,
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

/* ----------------------------------------------------------------- filters */
const state = reactive({ display: 'all', group: 'all', course: 'all' })

const kinds = computed(() => {
  const set = new Set<string>()
  model.value?.rows.forEach((r) =>
    Object.values(r.cells).forEach((c) => c.items.forEach((i) => i.kind && set.add(i.kind))),
  )
  return [...set]
})
const groups = computed(() => [...new Set((model.value?.rows ?? []).map((r) => r.group).filter(Boolean))] as string[])

// effective course of an item = its own mark, else its row's mark
const courseOf = (it: Item, r: Row) => it.course ?? r.course

const coursesPresent = computed(() => {
  const set = new Set<Course>()
  model.value?.rows.forEach((r) => {
    if (r.course) set.add(r.course)
    Object.values(r.cells).forEach((c) => c.items.forEach((i) => i.course && set.add(i.course)))
  })
  return set
})

interface FilterDef {
  key: 'display' | 'group' | 'course'
  label: string
  options: { value: string; label: string }[]
}
const filterDefs = computed<FilterDef[]>(() => {
  const m = model.value
  if (!m) return []
  const defs: FilterDef[] = []
  if (kinds.value.length > 1) {
    defs.push({
      key: 'display',
      label: 'Hiển thị',
      options: [
        { value: 'all', label: 'Cả hai' },
        ...kinds.value.map((k) => ({ value: k, label: m.kindLabels[k] ?? k })),
      ],
    })
  }
  if (groups.value.length > 1) {
    defs.push({
      key: 'group',
      label: m.groupLabel,
      options: [{ value: 'all', label: 'Tất cả' }, ...groups.value.map((g) => ({ value: g, label: g }))],
    })
  }
  if (coursesPresent.value.has('a') || coursesPresent.value.has('c')) {
    defs.push({
      key: 'course',
      label: 'Bệnh cảnh',
      options: [
        { value: 'all', label: 'Tất cả' },
        ...(['a', 'c'] as Course[])
          .filter((c) => coursesPresent.value.has(c))
          .map((c) => ({ value: c, label: c === 'a' ? 'Cấp' : 'Mạn' })),
      ],
    })
  }
  return defs
})

const showTags = computed(() => state.display === 'all' && kinds.value.length > 1)

/* ------------------------------------------------------------ view helpers */
interface ItemView extends Item {
  dim: boolean
}
interface CellView {
  col: Col
  items: ItemView[]
  na?: string
}
interface RowView {
  key: string
  row: Row
  dim: boolean
  cells: CellView[]
}
interface Section {
  group?: string
  rows: RowView[]
}

const sections = computed<Section[]>(() => {
  const m = model.value
  if (!m) return []
  const out: Section[] = []
  m.rows.forEach((row, idx) => {
    if (state.group !== 'all' && row.group !== state.group) return
    const dimRow = state.course !== 'all' && !!row.course && row.course !== state.course
    const view: RowView = {
      key: `r${idx}`,
      row,
      dim: dimRow,
      cells: m.columns.map((col) => {
        const cell = row.cells[col.id] ?? { items: [] }
        const items = cell.items
          .filter((i) => state.display === 'all' || i.kind === state.display || !i.kind)
          .map((i) => ({
            ...i,
            dim: state.course !== 'all' && (courseOf(i, row) ?? 'n') !== state.course && !dimRow,
          }))
        return { col, items, na: items.length ? undefined : cell.na }
      }),
    }
    const last = out[out.length - 1]
    if (last && last.group === row.group) last.rows.push(view)
    else out.push({ group: row.group, rows: [view] })
  })
  return out
})

const legend = computed(() => {
  const m = model.value
  if (!m) return []
  return (['a', 'c', 'n', 'x'] as Course[])
    .filter((c) => coursesPresent.value.has(c))
    .map((c) => ({ course: c, label: m.courseLabels[c] }))
})
const hasFlag = computed(() =>
  !!model.value?.rows.some((r) => Object.values(r.cells).some((c) => c.items.some((i) => i.flag))),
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

/* -------------------------------------------------- narrow layout + accordion */
const root = ref<HTMLElement | null>(null)
const narrow = ref(false)
let ro: ResizeObserver | undefined
onMounted(() => {
  // width 0 means "not visible yet" (e.g. inside a closed <details>): keep the wide layout
  // and let the ResizeObserver correct it once the matrix is shown
  const measure = () => {
    const w = root.value?.clientWidth ?? 0
    narrow.value = w > 0 && w < 720
  }
  measure()
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    ro = new ResizeObserver(measure)
    ro.observe(root.value)
  }
})
onBeforeUnmount(() => ro?.disconnect())

const openState = reactive<Record<string, boolean>>({})
const defaultOpen = computed(() => (model.value?.rows.length ?? 0) <= 4)
const isOpen = (key: string) => openState[key] ?? defaultOpen.value
const toggle = (key: string) => {
  if (narrow.value) openState[key] = !isOpen(key)
}
const setAll = (open: boolean) =>
  model.value?.rows.forEach((_, i) => (openState[`r${i}`] = open))
const allOpen = computed(() => (model.value?.rows ?? []).every((_, i) => isOpen(`r${i}`)))

const warn = computed(() => (import.meta.dev ? (model.value?.warnings ?? []) : []))
</script>

<template>
  <div ref="root" class="cm not-prose" :style="{ '--cm-cols': model?.columns.length ?? 1 }">
    <div v-if="parsed.error" class="cm-error" role="alert">
      <strong>Không đọc được ma trận.</strong> {{ parsed.error }}
    </div>

    <template v-else-if="model">
      <div v-if="model.title" class="cm-title">{{ model.title }}</div>

      <div v-if="warn.length" class="cm-warn">
        <div v-for="w in warn" :key="w">{{ w }}</div>
      </div>

      <div v-for="f in filterDefs" :key="f.key" class="cm-filter" role="group" :aria-label="f.label">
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

      <div v-if="narrow && model.rows.length > 1" class="cm-bulk">
        <button type="button" class="cm-link" @click="setAll(!allOpen)">
          {{ allOpen ? 'Thu gọn tất cả' : 'Mở tất cả' }}
        </button>
      </div>

      <div class="cm-scroll" role="region" :aria-label="model.title || 'Ma trận'" tabindex="0">
        <div class="cm-grid">
          <div class="cm-corner" aria-hidden="true" />
          <div
            v-for="c in model.columns"
            :key="c.id"
            class="cm-colhead"
            :class="{ 'is-hl': c.highlight }"
          >
            <span class="cm-colname">
              <i v-if="c.dot" class="cm-dot" :style="{ background: dotColor(c.dot) }" />
              {{ c.label }}
            </span>
            <span v-if="c.sub" class="cm-sub">{{ c.sub }}</span>
          </div>

          <template v-for="(s, si) in sections" :key="si">
            <div v-if="s.group" class="cm-group"><span>{{ s.group }}</span></div>

            <div
              v-for="r in s.rows"
              :key="r.key"
              class="cm-row"
              :class="{ 'is-open': isOpen(r.key), 'is-faded': r.dim }"
            >
              <div
                class="cm-rowhead"
                :role="narrow ? 'button' : undefined"
                :tabindex="narrow ? 0 : undefined"
                :aria-expanded="narrow ? isOpen(r.key) : undefined"
                @click="toggle(r.key)"
                @keydown.enter.prevent="toggle(r.key)"
                @keydown.space.prevent="toggle(r.key)"
              >
                <span class="cm-rowtext">
                  <span class="cm-rowname">
                    <i v-if="r.row.dot" class="cm-dot" :style="{ background: dotColor(r.row.dot) }" />
                    {{ r.row.name }}
                  </span>
                  <span v-if="r.row.sub" class="cm-sub">{{ r.row.sub }}</span>
                  <span v-if="r.row.course" class="cm-sub cm-course">
                    <i class="cm-dot" :style="{ background: courseVar(r.row.course) }" />
                    {{ model.courseLabels[r.row.course] }}
                  </span>
                </span>
                <span class="cm-chev" aria-hidden="true" />
              </div>

              <div
                v-for="c in r.cells"
                :key="c.col.id"
                class="cm-cell"
                :class="{ 'cm-cell--na': !c.items.length, 'is-hl': c.col.highlight }"
                :data-label="c.col.label"
              >
                <template v-if="c.items.length">
                  <div v-for="(it, ii) in c.items" :key="ii" class="cm-item" :class="{ 'is-dim': it.dim }">
                    <i
                      v-if="it.course"
                      class="cm-dot"
                      :class="{ 'is-hollow': it.course === 'x' }"
                      :style="{ '--c': courseVar(it.course) }"
                    />
                    <span class="cm-text">
                      <span v-if="showTags && it.kind" class="cm-tag">{{ it.kind }}</span>{{ it.text
                      }}<sup v-if="it.flag" class="cm-flag" title="Chưa có trong sách, cần kiểm chứng">*</sup>
                    </span>
                  </div>
                </template>
                <span v-else class="cm-na">{{ c.na || '—' }}</span>
              </div>
            </div>
          </template>
        </div>
      </div>

      <div v-if="legend.length" class="cm-legend">
        <span v-for="l in legend" :key="l.course" class="cm-legend-item">
          <i class="cm-dot" :class="{ 'is-hollow': l.course === 'x' }" :style="{ '--c': courseVar(l.course) }" />
          {{ l.label }}
        </span>
      </div>
      <p v-if="noteText" class="cm-note">{{ noteText }}</p>
    </template>
  </div>
</template>

<style>
/* Everything is prefixed "cm-" so it cannot leak into the rest of the site.
   Colours follow the site's .dark class and reuse its page background / violet tint. */
.cm {
  container: cm / inline-size;
  --cm-bg: #fff7ed;
  --cm-tint: #7c3aed;
  --cm-line: color-mix(in srgb, currentColor 20%, transparent);
  --cm-muted: color-mix(in srgb, currentColor 62%, transparent);
  --cm-cell: color-mix(in srgb, var(--cm-bg) 94%, var(--cm-tint));
  --cm-hl: color-mix(in srgb, var(--cm-bg) 88%, #0ea5e9);
  --cm-group: color-mix(in srgb, var(--cm-bg) 84%, #0ea5e9);
  --cm-green: #65a30d;
  --cm-red: #dc2626;
  --cm-gray: #94a3b8;
  --cm-amber: #d97706;
  --cm-blue: #2563eb;
  --cm-course-a: #ea580c;
  --cm-course-c: #7c6cf0;
  --cm-course-n: #94a3b8;
  --cm-course-x: #94a3b8;
  margin: 1.5rem 0;
  font-size: 0.9rem;
  line-height: 1.45;
}
.dark .cm {
  --cm-bg: #0f172a;
  --cm-tint: #a78bfa;
  --cm-green: #84cc16;
  --cm-red: #f87171;
  --cm-amber: #fbbf24;
  --cm-blue: #60a5fa;
  --cm-course-a: #fb7a4a;
  --cm-course-c: #a49cff;
}

.cm-title {
  font-weight: 700;
  font-size: 1.05rem;
  margin-bottom: 0.75rem;
}
.cm-error,
.cm-warn {
  border: 1px solid #f59e0b;
  background: color-mix(in srgb, var(--cm-bg) 85%, #f59e0b);
  border-radius: 0.5rem;
  padding: 0.6rem 0.8rem;
  margin-bottom: 0.75rem;
  font-size: 0.85rem;
}

/* ---- filters ---- */
.cm-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.6rem;
}
.cm-filter-label {
  min-width: 5.2rem;
  color: var(--cm-muted);
}
.cm-chip {
  min-height: 2.25rem;
  padding: 0 0.9rem;
  border: 1px solid var(--cm-line);
  border-radius: 0.6rem;
  background: transparent;
  color: inherit;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s;
}
.cm-chip:hover {
  border-color: var(--cm-tint);
}
.cm-chip.is-on {
  background: color-mix(in srgb, var(--cm-bg) 80%, var(--cm-tint));
  border-color: var(--cm-tint);
  font-weight: 600;
}
.cm-chip:focus-visible,
.cm-rowhead:focus-visible,
.cm-scroll:focus-visible {
  outline: 2px solid var(--cm-tint);
  outline-offset: 2px;
}
.cm-bulk {
  display: flex;
  justify-content: flex-end;
  margin: 0.25rem 0 0.4rem;
}
.cm-link {
  background: none;
  border: 0;
  padding: 0.25rem 0;
  font: inherit;
  font-size: 0.8rem;
  color: var(--cm-tint);
  cursor: pointer;
}

/* ---- desktop grid ---- */
.cm-scroll {
  overflow-x: auto;
  margin-top: 0.6rem;
  padding-bottom: 0.25rem;
  -webkit-overflow-scrolling: touch;
}
.cm-grid {
  display: grid;
  grid-template-columns: minmax(9.5rem, 11rem) repeat(var(--cm-cols), minmax(15rem, 1fr));
  gap: 0.4rem;
}
.cm-row {
  display: contents;
}
.cm-corner,
.cm-rowhead,
.cm-group > span {
  position: sticky;
  left: 0;
}
.cm-corner {
  background: var(--cm-bg);
  z-index: 2;
}
.cm-colhead {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.35rem 0.6rem;
  font-weight: 600;
  border-radius: 0.5rem;
}
.cm-colhead.is-hl {
  background: var(--cm-hl);
}
.cm-colname {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.cm-sub {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--cm-muted);
}
.cm-group {
  grid-column: 1 / -1;
  margin-top: 0.4rem;
  padding: 0.35rem 0.75rem;
  border-radius: 0.5rem;
  background: var(--cm-group);
  font-weight: 600;
  font-size: 0.85rem;
}
.cm-group > span {
  display: inline-block;
}
.cm-rowhead {
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 0.55rem 0.5rem 0.55rem 0.4rem;
  background: var(--cm-bg);
  /* fills the grid gap so scrolled cells never show through next to the pinned column */
  box-shadow: 0.4rem 0 0 var(--cm-bg);
}
.cm-rowtext {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.cm-rowname {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  font-weight: 600;
  line-height: 1.3;
}
.cm-rowname .cm-dot {
  margin-top: 0.4em;
}
.cm-chev {
  display: none;
}
.cm-cell {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--cm-line);
  border-radius: 0.6rem;
  background: var(--cm-cell);
  min-width: 0;
}
.cm-cell.is-hl {
  background: var(--cm-hl);
}
.cm-cell::before {
  display: none;
}
.cm-cell--na {
  justify-content: center;
  align-items: center;
  background: transparent;
  border-style: dashed;
  color: var(--cm-muted);
  font-size: 0.75rem;
  text-align: center;
}
.cm-item {
  display: flex;
  gap: 0.45rem;
  align-items: flex-start;
  overflow-wrap: anywhere;
  transition: opacity 0.15s;
}
.cm-text {
  min-width: 0;
}
.cm-tag {
  display: inline-block;
  margin-right: 0.35rem;
  padding: 0 0.3rem;
  border: 1px solid var(--cm-line);
  border-radius: 0.3rem;
  font-size: 0.65rem;
  line-height: 1.5;
  color: var(--cm-muted);
  vertical-align: 0.08em;
}
.cm-flag {
  margin-left: 0.1rem;
  font-weight: 700;
  color: var(--cm-amber);
  cursor: help;
}
.cm-dot {
  display: inline-block;
  flex: none;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  box-sizing: border-box;
  background: var(--c, currentColor);
}
.cm-item .cm-dot {
  margin-top: 0.42em;
}
.cm-dot.is-hollow {
  background: transparent;
  border: 1.5px solid var(--c);
}
.cm-item.is-dim,
.cm-row.is-faded > * {
  opacity: 0.22;
}

/* ---- legend + note ---- */
.cm-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.1rem;
  margin-top: 0.8rem;
  font-size: 0.8rem;
  color: var(--cm-muted);
}
.cm-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}
.cm-note {
  margin: 0.5rem 0 0;
  font-size: 0.8rem;
  color: var(--cm-muted);
}

/* ---- narrow container: every row becomes an accordion card ---- */
@container cm (max-width: 719px) {
  .cm-scroll {
    overflow: visible;
  }
  .cm-grid {
    display: block;
  }
  .cm-corner,
  .cm-colhead {
    display: none;
  }
  .cm-group {
    margin: 1rem 0 0.5rem;
  }
  .cm-row {
    display: block;
    margin-bottom: 0.5rem;
    border: 1px solid var(--cm-line);
    border-radius: 0.75rem;
    background: var(--cm-cell);
    overflow: hidden;
  }
  .cm-rowhead {
    position: static;
    box-shadow: none;
    background: transparent;
    align-items: center;
    padding: 0.75rem 0.9rem;
    cursor: pointer;
    min-height: 3rem;
  }
  .cm-chev {
    display: block;
    flex: none;
    width: 0.55rem;
    height: 0.55rem;
    margin: 0 0.2rem 0.2rem 0.6rem;
    border-right: 2px solid var(--cm-muted);
    border-bottom: 2px solid var(--cm-muted);
    transform: rotate(45deg);
    transition: transform 0.2s;
  }
  .cm-row.is-open .cm-chev {
    transform: rotate(-135deg);
    margin-bottom: -0.1rem;
  }
  .cm-row:not(.is-open) .cm-cell,
  .cm-cell--na {
    display: none;
  }
  .cm-cell {
    border: 0;
    border-top: 1px dashed var(--cm-line);
    border-radius: 0;
    background: transparent;
    padding: 0.7rem 0.9rem;
  }
  .cm-cell.is-hl {
    background: var(--cm-hl);
  }
  .cm-cell::before {
    content: attr(data-label);
    display: block;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--cm-muted);
  }
  .cm-filter-label {
    flex-basis: 100%;
    min-width: 0;
  }
}
</style>
