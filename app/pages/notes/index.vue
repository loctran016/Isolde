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
import type { Kind } from '#shared/utils/kinds'
const island = getIsland('/notes')!

useHead({
  title: island.pageTitle,
  meta: [{ name: 'description', content: island.description }],
})

definePageMeta({ title: island.pageTitle, titleIcon: island.titleIcon })

const { data: nav } = await useNotesNav()
const breakpoints = useBreakpoints(breakpointsTailwind)
const isLg = breakpoints.greaterOrEqual('xl')
const isSm = breakpoints.greaterOrEqual('sm') // phones show a shorter pagination

// 12 below lg (divides the 2- and 3-column grids), 24 from lg up (divides 3 and 4 columns)
const itemsPerPage = computed(() => (isLg.value ? 16 : 12))
const currentPage = ref(1)
const selectedKind = ref<Kind>('ly-thuyet')
const selectedSubject = ref('all')
const selectedTopic = ref('all') // subfolder inside the chosen subject
const onlyTodo = ref(false)
const search = ref('')

// Icon classes are written out in full here so UnoCSS can find them
const kindTabs: { id: Kind; label: string; icon: string }[] = [
  { id: 'ly-thuyet', label: 'Lý thuyết', icon: 'i-tabler-notebook' },
  { id: 'lam-sang', label: 'Lâm sàng', icon: 'i-tabler-stethoscope' },
  { id: 'sach', label: 'Sách', icon: 'i-tabler-books' },
]
const activeKind = computed(() => kindTabs.find((k) => k.id === selectedKind.value)!)

function pickKind(kind: Kind) {
  if (kind === selectedKind.value) return
  selectedKind.value = kind
  selectedSubject.value = 'all'
  onlyTodo.value = false
}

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

// Numbered separately inside each collection
const pinOrder = computed(
  () =>
    new Map(
      pinned.value
        .filter((path) => kindOfPath(path) === selectedKind.value)
        .map((path, i) => [path, i]),
    ),
)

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

// Folder names may come back as "Nội khoa", "Noi-khoa"..., so compare them loosely
const iconKey = (s: string) => normalize(s).replace(/[^a-z0-9]/g, '')
const subjectIcons = new Map(
  Object.entries(noteSubject as Record<string, string>).map(([name, icon]) => [iconKey(name), icon]),
)

// Every note below a folder, however deep
const leaves = (items: NavigationItem[] = []): NavigationItem[] =>
  items.flatMap((item) => [...(item.page !== false ? [item] : []), ...leaves(item.children)])

// nav: /notes -> one folder per collection -> parentfolder -> subfolder -> note
const notePages = computed<NoteCard[]>(() => {
  const root = nav.value?.[0]?.children?.find((c) => c.path === `/notes/${selectedKind.value}`)
  return leaves(root?.children).map((page) => {
    const parts = (page.stem ?? '').split('/').map(stripPrefix)
    const title = parts.at(-1) ?? page.title
    const subject = parts.length > 1 ? parts[0]! : 'Khác'
    const topic = parts.length > 2 ? parts[1]! : ''
    return {
      path: page.path,
      title,
      description: page.description,
      subject,
      topic,
      icon: subjectIcons.get(iconKey(subject)) ?? 'i-healthicons:medicines-24px',
      searchKey: normalize(`${title} ${topic}`),
    }
  })
})

// Second filter row: subfolders of the chosen folder
const topics = computed(() => {
  const subject = selectedSubject.value
  if (subject === 'all') return []
  return [
    ...new Set(notePages.value.filter((p) => p.subject === subject).map((p) => p.topic)),
  ].filter(Boolean)
})

const subjects = computed(() => {
  const counts = new Map<string, number>()
  for (const p of notePages.value) counts.set(p.subject, (counts.get(p.subject) ?? 0) + 1)
  return [...counts].map(([name, count]) => ({ name, count }))
})

// Count only pins that still exist (a renamed or deleted note won't inflate it)
const todoCount = computed(() => notePages.value.filter((p) => pinOrder.value.has(p.path)).length)

// ---- Filter pills: two brick-like rows that scroll sideways together; the arrow shows all ----
type Pill = {
  key: string
  kind: 'all' | 'todo' | 'subject'
  label: string
  count: number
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
  44 + (p.label.length + String(p.count).length) * 7.5 + (p.kind === 'todo' ? 18 : 0)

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

// ---- Opened from a note's breadcrumb as /notes?kind=lam-sang&subject=Nội khoa ----
const route = useRoute()
const router = useRouter()

// A selected pill can be off screen in the sideways-scrolling rows, so bring it into view
function scrollActivePill() {
  pillsEl.value
    ?.querySelector('[data-active="true"]')
    ?.scrollIntoView({ inline: 'center', block: 'nearest' })
}

function applyQuery() {
  const k = route.query.kind
  selectedKind.value = isKind(k) ? k : 'ly-thuyet'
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
watch(() => [route.query.kind, route.query.subject], applyQuery)

// Keep the address in step with the filters, so Back, Reload and shared links keep them
watch([selectedKind, selectedSubject], ([kind, subject]) => {
  selectedTopic.value = 'all'
  const query = {
    ...route.query,
    kind: kind === 'ly-thuyet' ? undefined : kind,
    subject: subject === 'all' ? undefined : subject,
  }
  if (query.kind === route.query.kind && query.subject === route.query.subject) return
  router.replace({ query })
})

const filteredPages = computed(() => {
  const q = normalize(search.value)
  const matches = notePages.value.filter(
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

watch([selectedKind, selectedSubject, selectedTopic, search, onlyTodo], () => {
  currentPage.value = 1
})
</script>

<template>
  <div class="i-healthicons:gastroenterology hidden"></div>
  <div class="i-healthicons:medicines-24px hidden"></div>
  <main class="mx-auto pb-4 w-full max-w-6xl px-3 md:px-6">
    <div class="my-4 lg:my-6 space-y-4">
      <!-- Title + collection switch -->
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="flex items-center gap-2 text-2xl font-bold font-head">
          <span
            :class="activeKind.icon"
            class="text-purple-600 dark:text-island-lilac"
            aria-hidden="true"
          />
          {{ activeKind.label }}
        </h1>
        <div
          role="group"
          aria-label="Chọn loại ghi chú"
          class="flex w-full gap-1 rounded-lg border border-purple-300/30 p-1 sm:w-auto"
        >
          <button
            v-for="k in kindTabs"
            :key="k.id"
            type="button"
            class="flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors sm:flex-none"
            :class="
              selectedKind === k.id
                ? 'bg-island-accent text-white'
                : 'opacity-70 hover:bg-island-accent/15 hover:opacity-100'
            "
            :aria-pressed="selectedKind === k.id"
            @click="pickKind(k.id)"
          >
            <span :class="k.icon" aria-hidden="true" />
            {{ k.label }}
          </button>
        </div>
      </header>

      <!-- Search -->
      <div class="flex items-center gap-2">
        <div class="relative min-w-0 flex-1">
        <span
          class="i-solar:magnifer-linear absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-white/60 pointer-events-none"
        />
        <input
          v-model="search"
          type="search"
          inputmode="search"
          autocomplete="off"
          placeholder="Tìm ghi chú…"
          aria-label="Tìm ghi chú"
          class="field w-full h-10 pl-9 pr-10 py-2 text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          v-if="search"
          type="button"
          aria-label="Xoá tìm kiếm"
          class="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-stone-500 hover:text-stone-900 dark:text-white/60 dark:hover:text-white cursor-pointer transition-colors duration-200"
          @click="search = ''"
        >
          <span class="i-solar:close-circle-line-duotone block" />
        </button>
        </div>
        <ExamLaunchBubble />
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
                class="pill"
                :class="isActive(p) ? 'pill-active' : 'pill-idle'"
                :data-active="isActive(p)"
                @click="pickPill(p)"
              >
                <span v-if="p.kind === 'todo'" class="i-solar:pin-bold" />
                {{ p.label }}
                <span class="opacity-70">{{ p.count }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Only shown when the pills need more than the visible width -->
        <button
          v-if="pillsOverflow || pillsExpanded"
          type="button"
          class="pill-idle flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors"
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

      <!-- Subfolder filter: shown once a folder is picked -->
      <div v-if="topics.length" class="flex flex-wrap gap-1.5">
        <button
          v-for="topic in ['all', ...topics]"
          :key="topic"
          type="button"
          class="rounded-lg border px-2.5 py-1 text-xs transition-colors cursor-pointer"
          :class="selectedTopic === topic ? 'topic-active' : 'pill-idle'"
          :aria-pressed="selectedTopic === topic"
          @click="selectedTopic = topic"
        >
          {{ topic === 'all' ? 'Tất cả nhóm' : topic }}
        </button>
      </div>

      <!-- Cards -->
      <ul
        ref="listRef"
        class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-stretch w-full gap-3"
      >
        <li
          v-for="{ path, title, description, subject, topic, icon } in pagedPages"
          :key="path"
          class="tile group relative min-w-0"
          :class="pinOrder.has(path) ? 'tile-pinned' : 'tile-idle'"
        >
          <NuxtLink :to="path" :prefetch="false" class="flex flex-col gap-3 h-full min-w-0 p-4">
            <!-- Eyebrow: subject · topic -->
            <div
              class="flex items-center gap-2 min-w-0 pr-12 text-xs text-purple-700 dark:text-white/70 font-head"
            >
              <span :class="icon" class="text-lg shrink-0 text-purple-600 dark:text-island-lilac"></span>
              <span class="truncate">
                {{ subject }}
                <span v-if="topic" class="opacity-50 mx-0.5">·</span>
                <span class="font-bold dark:text-white/90">{{ topic }}</span>
              </span>
            </div>

            <!-- Title -->
            <h3
              class="text-sm md:text-base font-bold leading-snug dark:text-white/95 group-hover:underline underline-offset-4 decoration-purple-400/60"
            >
              {{ title }}
            </h3>

            <!-- Description (only if the note has one) -->
            <p v-if="description" class="text-xs opacity-70 line-clamp-2">
              {{ description }}
            </p>

            <!-- Footer arrow -->
            <span
              class="i-solar:arrow-right-linear mt-auto ml-auto text-purple-700 dark:text-island-lilac opacity-70 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-1"
            />
          </NuxtLink>

          <!-- Pin (a sibling of the link, so it never triggers navigation) -->
          <button
            type="button"
            class="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors"
            :class="
              pinOrder.has(path)
                ? 'text-island-accent dark:text-island-lilac'
                : 'text-stone-500 hover:text-stone-900 dark:text-white/60 dark:hover:text-white'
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
        <template v-if="search"> Không tìm thấy ghi chú nào cho "{{ search }}". </template>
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
        :sibling-count="isSm ? 1 : 0"
        show-edges
        class="mt-4 md:mt-6 mx-auto max-w-full"
      >
        <PaginationList v-slot="{ items }" class="flex flex-wrap items-center justify-center gap-1">
          <PaginationFirst class="hidden sm:inline-block px-2 py-1 rounded disabled:opacity-40 cursor-pointer"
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
              class="px-2.5 sm:px-3 py-1 cursor-pointer rounded transition-colors hover:bg-island-accent/15 data-[selected]:bg-island-accent data-[selected]:text-white"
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
          <PaginationLast class="hidden sm:inline-block px-2 py-1 rounded disabled:opacity-40 cursor-pointer"
            >»</PaginationLast
          >
        </PaginationList>
      </PaginationRoot>
    </div>
  </main>
</template>
