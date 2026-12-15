<script setup lang="ts">
import type { NavigationItem } from 'comark-content'
import { useAutoAnimate } from '@formkit/auto-animate/vue'
import {
  PaginationEllipsis,
  PaginationFirst,
  PaginationLast,
  PaginationList,
  PaginationListItem,
  PaginationNext,
  PaginationPrev,
  PaginationRoot,
} from 'reka-ui'
import { breakpointsTailwind, useBreakpoints, useResizeObserver, useScroll } from '@vueuse/core'
import noteSubject from '~/data/noteSubject.js'
const island = getIsland('/notes')!

useHead({
  title: island.pageTitle,
  meta: [{ name: 'description', content: island.description }],
})

definePageMeta({ title: island.pageTitle, titleIcon: island.titleIcon })

const { data: nav } = await useNotesNav()
const {
  data: books,
  execute: loadBooks,
  status,
  error,
} = await useAsyncData(
  'note-books',
  () => $fetch<Array<{ title: string; category: string; path: string }>>('/api/content/books'),
  { immediate: false },
)

const breakpoints = useBreakpoints(breakpointsTailwind)
const isLg = breakpoints.greaterOrEqual('xl')

// 12 below lg (divides the 2- and 3-column grids), 24 from lg up (divides 3 and 4 columns)
const itemsPerPage = computed(() => (isLg.value ? 16 : 12))
const currentPage = ref(1)
const selectedSubject = ref('all')
const selectedTopic = ref('all') // subfolder (notes) or category (books) inside the chosen subject
const onlyTodo = ref(false)
const search = ref('')

const [listRef] = useAutoAnimate({ duration: 200 })

// "1.Tim mạch" -> "Tim mạch" (leaves "1.5 mg" and "1.2.x" alone)
function stripPrefix(s: string) {
  return s.replace(/^\d+\.(?=\D)\s*/, '')
}

function label(item: NavigationItem, depth?: number) {
  const parts = (item.stem?.split('/') ?? []).map(stripPrefix)
  return depth === undefined ? parts.at(-1) : parts[depth]
}

// Lowercase, strip Vietnamese diacritics (đ isn't decomposed by NFD, so map it by hand)
function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/đ/g, 'd')
    .trim()
}

// ---- Todo pins (ordered by the time you pinned them, saved in the browser) ----
const PIN_KEY = 'notes-pinned'
const pinned = ref<string[]>([])
const pinsLoaded = ref(false)

onMounted(() => {
  try {
    const parsed = JSON.parse(localStorage.getItem(PIN_KEY) ?? '[]')
    if (Array.isArray(parsed)) pinned.value = parsed.filter((x) => typeof x === 'string')
  } catch {}
  pinsLoaded.value = true
})

watch(pinned, (value) => {
  if (!pinsLoaded.value) return
  try {
    localStorage.setItem(PIN_KEY, JSON.stringify(value))
  } catch {}
})

const pinOrder = computed(() => new Map(pinned.value.map((path, i) => [path, i])))

function togglePin(path: string) {
  pinned.value = pinOrder.value.has(path)
    ? pinned.value.filter((p) => p !== path)
    : [...pinned.value, path]
}

type NoteCard = {
  path: string
  title: string
  description?: string
  subject: string
  topic: string
  icon: string
  searchKey: string
}

const notePages = computed<NoteCard[]>(() =>
  (nav.value?.[0]?.children ?? []).flatMap((folder) =>
    (folder.children ?? []).flatMap((subfolder) =>
      (subfolder.children ?? []).map((page) => {
        const title = label(page) ?? page.title
        return {
          path: page.path,
          title,
          description: page.description,
          subject: label(folder, 0) ?? '',
          topic: label(subfolder, 1) ?? '',
          icon: noteSubject[folder.title] ?? 'i-healthicons:medicines-24px',
          searchKey: normalize(title),
        }
      }),
    ),
  ),
)

const bookPages = computed<NoteCard[]>(() =>
  (books.value ?? []).map((book) => ({
    path: book.path,
    title: book.title,
    subject: 'Sách',
    topic: book.category,
    icon: 'i-solar:book-bookmark-minimalistic-line-duotone',
    searchKey: normalize(`${book.title} ${book.category}`),
  })),
)

const bookCategories = computed(() =>
  [...new Set(bookPages.value.map((book) => book.topic))].sort((a, b) =>
    a.localeCompare(b, 'vi', { numeric: true }),
  ),
)

// Second filter row: subfolders of the chosen folder (notes keep their folder order), or book categories
const topics = computed(() => {
  const subject = selectedSubject.value
  if (subject === 'all') return []
  if (subject === 'Sách') return bookCategories.value
  return [
    ...new Set(notePages.value.filter((p) => p.subject === subject).map((p) => p.topic)),
  ].filter(Boolean)
})

const subjects = computed(() => {
  const counts = new Map<string, number>()
  for (const p of notePages.value) counts.set(p.subject, (counts.get(p.subject) ?? 0) + 1)
  return [
    ...[...counts].map(([name, count]) => ({ name, count })),
    { name: 'Sách', count: books.value ? bookPages.value.length : null },
  ]
})

// Count only pins that still exist (a renamed or deleted note won't inflate it)
const todoCount = computed(() => notePages.value.filter((p) => pinOrder.value.has(p.path)).length)

// ---- Filter pills: two brick-like rows that scroll sideways together; the arrow shows all ----
type Pill = {
  key: string
  kind: 'all' | 'todo' | 'subject'
  label: string
  count: number | null
}

const pills = computed<Pill[]>(() => [
  { key: 'all', kind: 'all', label: 'Tất cả', count: notePages.value.length },
  { key: 'todo', kind: 'todo', label: 'Chưa ôn', count: todoCount.value },
  ...subjects.value.map((s) => ({
    key: s.name,
    kind: 'subject' as const,
    label: s.name,
    count: s.count,
  })),
])

const pillsExpanded = ref(false)

// Rough width of a pill from its text, only used to balance the two rows
const pillWidth = (p: Pill) =>
  44 + (p.label.length + String(p.count ?? '').length) * 7.5 + (p.kind === 'todo' ? 18 : 0)

// Two rows: each pill goes to the row that is shorter so far, so both rows end at about the same
// place and the pills keep their own widths. Expanded: one list that wraps by itself.
const pillRows = computed<Pill[][]>(() => {
  if (pillsExpanded.value) return [pills.value]
  const rows: Pill[][] = [[], []]
  const used = [0, 0]
  for (const p of pills.value) {
    const r = used[0] <= used[1] ? 0 : 1
    rows[r].push(p)
    used[r] += pillWidth(p) + 8
  }
  return rows
})

const isActive = (p: Pill) =>
  p.kind === 'all'
    ? selectedSubject.value === 'all' && !onlyTodo.value
    : p.kind === 'todo'
      ? onlyTodo.value
      : selectedSubject.value === p.label

function pickPill(p: Pill) {
  if (p.kind === 'all') {
    selectedSubject.value = 'all'
    onlyTodo.value = false
  } else if (p.kind === 'todo') {
    selectedSubject.value = 'all'
    onlyTodo.value = !onlyTodo.value
  } else {
    selectedSubject.value = p.label
    onlyTodo.value = false
  }
}

const pillsEl = ref<HTMLElement>()
const pillsOverflow = ref(false) // do the pills need more width than the screen has?
const { arrivedState } = useScroll(pillsEl)

function measurePills() {
  const el = pillsEl.value
  if (!el || pillsExpanded.value) return // measured only in the two-row layout
  pillsOverflow.value = el.scrollWidth > el.clientWidth + 1
}
useResizeObserver(pillsEl, measurePills) // runs again when the width changes
watch([pills, pillsExpanded], () => nextTick(measurePills))
onMounted(() => nextTick(measurePills))

// Soft fade on the side that still has pills to scroll to
const pillsFade = computed(() => {
  if (pillsExpanded.value || !pillsOverflow.value) return undefined
  const left = arrivedState.left ? '#000 0' : 'transparent 0, #000 2.5rem'
  const right = arrivedState.right ? '#000 100%' : '#000 calc(100% - 2.5rem), transparent 100%'
  const mask = `linear-gradient(to right, ${left}, ${right})`
  return { maskImage: mask, WebkitMaskImage: mask }
})

// ---- Opened from a note's breadcrumb as /notes?subject=Nội khoa: select that pill ----
const route = useRoute()
const router = useRouter()

// A selected pill can be off screen in the sideways-scrolling rows, so bring it into view
function scrollActivePill() {
  pillsEl.value
    ?.querySelector('[data-active="true"]')
    ?.scrollIntoView({ inline: 'center', block: 'nearest' })
}

function applyQuery() {
  const s = route.query.subject
  const wanted = typeof s === 'string' ? s : 'all'
  // an unknown name (a renamed folder, a typed URL) falls back to "Tất cả"
  selectedSubject.value = subjects.value.some((x) => x.name === wanted) ? wanted : 'all'
  if (selectedSubject.value !== 'all') {
    onlyTodo.value = false
    nextTick(() => requestAnimationFrame(scrollActivePill))
  }
}

// Client only (like the pins above), so the prerendered page and the first client render match
onMounted(applyQuery)
watch(() => route.query.subject, applyQuery) // e.g. the notes icon in the header (no ?subject) resets it

// Keep the address in step with the chosen pill, so Back, Reload and shared links keep the filter
watch(selectedSubject, (s) => {
  if (s === 'Sách' && !books.value) void loadBooks()
  selectedTopic.value = 'all'
  const current = typeof route.query.subject === 'string' ? route.query.subject : 'all'
  if (s === current) return
  router.replace({ query: { ...route.query, subject: s === 'all' ? undefined : s } })
})

const filteredPages = computed(() => {
  const q = normalize(search.value)
  const source = selectedSubject.value === 'Sách' ? bookPages.value : notePages.value
  const matches = source.filter(
    (p) =>
      (selectedSubject.value === 'all' || p.subject === selectedSubject.value) &&
      (selectedTopic.value === 'all' || p.topic === selectedTopic.value) &&
      (!q || p.searchKey.includes(q)),
  )
  const order = pinOrder.value
  const pinnedFirst = matches
    .filter((p) => order.has(p.path))
    .sort((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0))

  if (onlyTodo.value) return pinnedFirst
  return [...pinnedFirst, ...matches.filter((p) => !order.has(p.path))]
})

const pagedPages = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage.value
  return filteredPages.value.slice(start, start + itemsPerPage.value)
})

watch([selectedSubject, selectedTopic, search, onlyTodo], () => {
  currentPage.value = 1
})
</script>

<template>
  <div class="i-healthicons:gastroenterology hidden"></div>
  <div class="i-healthicons:medicines-24px hidden"></div>
  <main class="mx-auto pb-4 w-full max-w-6xl px-3 md:px-6">
    <div class="my-4 lg:my-6 space-y-4 card">
      <!-- Search -->
      <div class="relative">
        <span
          class="i-solar:magnifer-linear absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
        />
        <input
          v-model="search"
          type="search"
          inputmode="search"
          autocomplete="off"
          placeholder="Tìm ghi chú…"
          aria-label="Tìm ghi chú"
          class="w-full rounded-lg border border-purple-300/30 bg-purple-50/25 dark:bg-purple-950/20 pl-9 pr-10 py-2 text-sm outline-none transition-colors placeholder:opacity-60 focus:border-purple-400 [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          v-if="search"
          type="button"
          aria-label="Xoá tìm kiếm"
          class="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 opacity-60 hover:opacity-100 cursor-pointer transition-all duration-200"
          @click="search = ''"
        >
          <span class="i-solar:close-circle-line-duotone block" />
        </button>
      </div>

      <!-- Filters: two brick-like rows you can swipe sideways; the arrow shows all of them at once -->
      <div class="flex items-start gap-2">
        <div
          ref="pillsEl"
          class="min-w-0 flex-1"
          :class="
            pillsExpanded
              ? ''
              : 'overflow-x-auto overscroll-x-contain scrollbar-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
          "
          :style="pillsFade"
        >
          <div class="flex flex-col gap-2" :class="pillsExpanded ? '' : 'w-max'">
            <div
              v-for="(row, r) in pillRows"
              :key="r"
              class="flex gap-2"
              :class="pillsExpanded ? 'flex-wrap' : 'flex-nowrap'"
            >
              <button
                v-for="p in row"
                :key="p.key"
                type="button"
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm border transition-colors cursor-pointer whitespace-nowrap"
                :class="
                  p.label === 'Sách'
                    ? isActive(p)
                      ? 'bg-pink-600 border-pink-600 text-white'
                      : 'border-pink-300/50 hover:bg-pink-500/20'
                    : isActive(p)
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'border-purple-300/50 hover:bg-purple-500/20'
                "
                :data-active="isActive(p)"
                @click="pickPill(p)"
              >
                <span v-if="p.kind === 'todo'" class="i-solar:pin-bold" />
                <span
                  v-else-if="p.label === 'Sách'"
                  class="i-solar:book-bookmark-minimalistic-line-duotone"
                />
                {{ p.label }}
                <span v-if="p.count !== null" class="opacity-70">{{ p.count }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Only shown when the pills need more than the visible width -->
        <button
          v-if="pillsOverflow || pillsExpanded"
          type="button"
          class="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-purple-300/50 transition-colors hover:bg-purple-500/20"
          :aria-label="pillsExpanded ? 'Thu gọn bộ lọc' : 'Xem tất cả bộ lọc'"
          :aria-expanded="pillsExpanded"
          @click="pillsExpanded = !pillsExpanded"
        >
          <span
            class="i-solar:alt-arrow-down-linear block transition-transform duration-200"
            :class="pillsExpanded ? 'rotate-180' : ''"
          />
        </button>
      </div>

      <!-- Subfolder filter: shown once a folder (or Sách) is picked -->
      <div v-if="topics.length" class="flex flex-wrap gap-1.5">
        <button
          v-for="topic in ['all', ...topics]"
          :key="topic"
          type="button"
          class="rounded-lg border px-2.5 py-1 text-xs transition-colors cursor-pointer"
          :class="
            selectedSubject === 'Sách'
              ? selectedTopic === topic
                ? 'bg-pink-400:90 dark:bg-pink-900:90 border-pink-600:80 text-white'
                : 'border-pink-300/50 hover:bg-pink-500/20'
              : selectedTopic === topic
                ? 'bg-purple-400:90 dark:bg-purple-900:90 border-purple-600:80 text-white'
                : 'border-purple-300/50 hover:bg-purple-500/20'
          "
          :aria-pressed="selectedTopic === topic"
          @click="selectedTopic = topic"
        >
          {{ topic === 'all' ? 'Tất cả nhóm' : topic }}
        </button>
      </div>

      <!-- Cards -->
      <ul
        ref="listRef"
        class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-stretch w-full gap-3"
      >
        <li
          v-for="{ path, title, description, subject, topic, icon } in pagedPages"
          :key="path"
          class="group relative rounded-lg border bg-purple-50/25 dark:bg-purple-950/40 hover:bg-purple-50/40 dark:hover:bg-purple-900/40 transition-colors duration-200"
          :class="
            pinOrder.has(path)
              ? 'border-purple-400/60'
              : 'border-purple-300/20 hover:border-purple-300/50'
          "
        >
          <NuxtLink :to="path" class="flex flex-col gap-3 h-full p-4">
            <!-- Eyebrow: subject · topic -->
            <div
              class="flex items-center gap-2 pr-12 text-xs text-purple-600 dark:text-purple-300 font-head"
            >
              <span :class="icon" class="text-lg shrink-0"></span>
              <span class="truncate">
                {{ subject }}
                <span class="opacity-50 mx-0.5">·</span>
                <span class="font-bold">{{ topic }}</span>
              </span>
            </div>

            <!-- Title -->
            <h3
              class="text-sm md:text-base font-bold leading-snug group-hover:underline underline-offset-4 decoration-purple-400/60"
            >
              {{ title }}
            </h3>

            <!-- Description (only if the note has one) -->
            <p v-if="description" class="text-xs opacity-70 line-clamp-2">
              {{ description }}
            </p>

            <!-- Footer arrow -->
            <span
              class="i-solar:arrow-right-linear mt-auto ml-auto text-purple-600 dark:text-purple-300 opacity-50 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-1"
            />
          </NuxtLink>

          <!-- Pin (a sibling of the link, so it never triggers navigation) -->
          <button
            v-if="subject !== 'Sách'"
            type="button"
            class="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-opacity"
            :class="
              pinOrder.has(path)
                ? 'text-pink-600 dark:text-pink-300'
                : 'opacity-50 hover:opacity-100'
            "
            :aria-pressed="pinOrder.has(path)"
            :aria-label="pinOrder.has(path) ? 'Bỏ ghim' : 'Ghim để ôn'"
            @click="togglePin(path)"
          >
            <span v-if="pinOrder.has(path)" class="font-bold tabular-nums">
              {{ (pinOrder.get(path) ?? 0) + 1 }}
            </span>
            <span :class="pinOrder.has(path) ? 'i-solar:pin-bold' : 'i-solar:pin-linear'" />
          </button>
        </li>
      </ul>

      <p v-if="!filteredPages.length" class="text-center opacity-60 py-8">
        <template v-if="selectedSubject === 'Sách' && status === 'pending'">
          Đang tải sách…
        </template>
        <template v-else-if="selectedSubject === 'Sách' && (status === 'error' || error)">
          Không tải được danh sách sách.
          <button type="button" class="underline cursor-pointer" @click="loadBooks()">
            Thử lại
          </button>
        </template>
        <template v-else-if="selectedSubject === 'Sách' && status === 'success' && !bookPages.length">
          Chưa có sách nào.
        </template>
        <template v-else-if="search"> Không tìm thấy ghi chú nào cho “{{ search }}”. </template>
        <template v-else-if="onlyTodo">
          Chưa ghim ghi chú nào. Bấm biểu tượng ghim trên thẻ để thêm vào danh sách ôn.
        </template>
        <template v-else> Chưa có ghi chú nào. </template>
      </p>

      <!-- Pagination -->
      <PaginationRoot
        v-if="filteredPages.length > itemsPerPage"
        v-model:page="currentPage"
        :total="filteredPages.length"
        :items-per-page="itemsPerPage"
        :sibling-count="1"
        show-edges
        class="mt-4 md:mt-6 max-w-9/10"
      >
        <PaginationList v-slot="{ items }" class="flex items-center justify-center gap-1">
          <PaginationFirst class="px-2 py-1 rounded disabled:opacity-40 cursor-pointer"
            >«</PaginationFirst
          >
          <PaginationPrev class="px-2 py-1 rounded disabled:opacity-40 cursor-pointer"
            >‹</PaginationPrev
          >
          <template v-for="(p, index) in items">
            <PaginationListItem
              v-if="p.type === 'page'"
              :key="index"
              :value="p.value"
              class="px-3 py-1 cursor-pointer rounded data-[selected]:bg-purple-600 data-[selected]:text-white"
            >
              {{ p.value }}
            </PaginationListItem>
            <PaginationEllipsis v-else :key="p.type + index" :index="index"
              >&#8230;</PaginationEllipsis
            >
          </template>
          <PaginationNext class="px-2 py-1 rounded disabled:opacity-40 cursor-pointer"
            >›</PaginationNext
          >
          <PaginationLast class="px-2 py-1 rounded disabled:opacity-40 cursor-pointer"
            >»</PaginationLast
          >
        </PaginationList>
      </PaginationRoot>
    </div>
    <ExamLaunchBubble />
  </main>
</template>
