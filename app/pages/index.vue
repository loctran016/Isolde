<script setup lang="ts">
import { Motion } from 'motion-v'
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'

useSeoMeta({ title: 'Lộc' })

// ───────── Nội dung: sửa ở đây ─────────
const avatar = '/home/avatar.jpeg' // SVG chân dung → public/me.svg (nên là hình có nền trong suốt)
const links = [
  { icon: 'i-tabler-brand-facebook', label: 'Facebook', href: 'https://facebook.com/trantanloc016' },
  { icon: 'i-tabler-brand-github', label: 'GitHub', href: 'https://github.com/loctran016' },
]
const intro =
  'Dạ con chào cô/chú, con là sinh viên Y3 đến từ trường ĐH Y Dược TP.HCM, hôm nay con xin phép đến hỏi bệnh mình ạ...'
const thisYear = new Date().getFullYear()
const timeline = [
  { when: '2020', title: 'Lớp 9/4 thầy Lập mãi nhớ' },
  { when: '2021 – 2024', title: '10 Toán tại PTNK', sub: 'Đội tuyển Sinh 2223 mãi iu' },
  { when: '2024 – 2026', title: 'Đại học Y Dược TP.HCM' },
]
// Ghi chú kế bên ảnh (thứ tự = ảnh mới nhất → cũ hơn)
const notes = [
  { title: 'Kỉ niệm 1', date: 'dd/mm/yyyy', text: 'Viết kỉ niệm đáng nhớ ở đây.' },
  { title: 'Kỉ niệm 2', date: 'dd/mm/yyyy', text: 'Viết kỉ niệm đáng nhớ ở đây.' },
  { title: 'Kỉ niệm 3', date: 'dd/mm/yyyy', text: 'Viết kỉ niệm đáng nhớ ở đây.' },
]
const projects = [
  { icon: 'i-tabler-notebook', name: 'Notes Island', desc: 'Ghi chú y khoa tiếng Việt, dùng mượt trên cả iPad.', tags: ['Nuxt', 'UnoCSS'] },
  { icon: 'i-tabler-flask', name: 'Dự án 2', desc: 'Mô tả ngắn về dự án.', tags: ['Tag'] },
  { icon: 'i-tabler-stethoscope', name: 'Dự án 3', desc: 'Mô tả ngắn về dự án.', tags: ['Tag'] },
]

// ───────── Ảnh: lấy 3 ảnh mới nhất trong assets/memory ─────────
// - Đặt ảnh ở `assets/memory/` (KHÔNG phải `public/` -- public không glob được)
// - Đặt tên bắt đầu bằng ngày: 2025-03-14-xxx.jpg → sort theo thời gian
const found = import.meta.glob('~/assets/memory/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const allPhotos = Object.entries(found)
  .sort(([a], [b]) => b.localeCompare(a)) // mới nhất trước
  .map(([path, url]) => ({
    src: url,
    name: path.split('/').pop()!.replace(/\.[^.]+$/, ''), // tên file bỏ đuôi
  }))

// Ghép ghi chú theo thứ tự (notes[0] = ảnh mới nhất).
// Ảnh nào không có ghi chú tương ứng → dùng tên file làm title, date/text rỗng.
const memories = allPhotos.map((p, i) => {
  const note = notes[i]
  return {
    src: p.src,
    title: note?.title ?? p.name,
    date: note?.date ?? '',
    text: note?.text ?? '',
  }
})

// Tile preview: chỉ 3 ảnh mới nhất
const tiles = memories.slice(0, 3)

const open = ref<number | null>(null)
const cur = computed(() => memories[open.value ?? 0]!)
const step = (d: number) => {
  if (open.value !== null) open.value = (open.value + d + memories.length) % memories.length
}

// ───────── Hiệu ứng gõ chữ ─────────
const typed = ref('')
const reduce = usePreferredReducedMotion()
const { pause, resume } = useIntervalFn(
  () => {
    typed.value = intro.slice(0, typed.value.length + 1)
    if (typed.value === intro) pause()
  },
  45,
  { immediate: false },
)
const { start } = useTimeoutFn(resume, 700, { immediate: false })
onMounted(() => (reduce.value === 'reduce' ? (typed.value = intro) : start()))

// ───────── Bóng tím phía sau ảnh ─────────
const echoes = [
  { x: '-5%', y: '4%', o: 0.5, d: '0s' },
  { x: '-10%', y: '8%', o: 0.3, d: '-2.3s' },
  { x: '-15%', y: '12%', o: 0.15, d: '-4.6s' },
]

// ───────── Hiện dần khi cuộn tới ─────────
const reveal = (i = 0, x = 0) => ({
  initial: { opacity: 0, y: 28, x },
  whileInView: { opacity: 1, y: 0, x: 0 },
  inViewOptions: { once: true, amount: 0.25 },
  transition: { duration: 0.6, delay: i * 0.12, ease: 'easeOut' },
})
</script>

<template>
  <div class="mx-auto w-full max-w-6xl px-4 text-island-ink dark:text-white">
    <!-- 1. Hello -->
    <section class="hero flex flex-col items-center justify-center gap-10 py-10 lg:flex-row lg:gap-16">
      <Motion v-bind="reveal(0)" class="relative aspect-square w-64 shrink-0 sm:w-80 lg:w-[min(26rem,55svh)]">
        <span
          v-for="(g, i) in echoes"
          :key="i"
          class="echo absolute inset-0 bg-island-accent"
          :style="{ '--mask': `url(${avatar})`, '--x': g.x, '--y': g.y, opacity: g.o, animationDelay: g.d }"
        />
        <img :src="avatar" alt="Lộc" class="relative size-full object-contain" />
      </Motion>

      <div class="max-w-xl text-center lg:text-left">
        <Motion as="h1" v-bind="reveal(1)" class="font-head text-4xl font-semibold lg:text-5xl">
          Xin chào, mình là
          <span class="name text-island-accent dark:text-island-lilac">Lộc</span>
        </Motion>

        <Motion as="p" v-bind="reveal(2)" class="mt-5 grid text-sm leading-relaxed opacity-30" :aria-label="intro">
          <!-- bản ẩn giữ chỗ để khung chữ không giật khi đang gõ -->
          <span class="invisible col-start-1 row-start-1" aria-hidden="true">{{ intro }}</span>
          <span class="col-start-1 row-start-1" aria-hidden="true">{{ typed }}<i class="caret" /></span>
        </Motion>

        <Motion v-bind="reveal(3)" class="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
          <span class="text-sm opacity-70">Tìm hiểu thêm về mình tại:</span>
          <a v-for="l in links" :key="l.label" :href="l.href" target="_blank" rel="noopener" class="pill pill-idle">
            <span :class="l.icon" />{{ l.label }}
          </a>
        </Motion>
      </div>
    </section>

    <!-- 2. Kỉ niệm -->
    <section class="grid items-center gap-12 py-20 lg:grid-cols-2">
      <div>
        <Motion as="h2" v-bind="reveal()" class="font-head text-4xl font-semibold">Kỉ niệm</Motion>
        <Motion as="p" v-bind="reveal(1)" class="mt-1 font-head text-xl text-island-accent dark:text-island-lilac">
          2020 – {{ thisYear }}
        </Motion>

        <ol class="relative mt-8 space-y-8 pl-8">
          <!-- đường nối vẽ dần từ trên xuống -->
          <Motion
            as="span"
            class="absolute bottom-2 left-[7px] top-2 w-0.5 origin-top bg-island-accent/40 dark:bg-island-lilac/40"
            :initial="{ scaleY: 0 }"
            :while-in-view="{ scaleY: 1 }"
            :in-view-options="{ once: true, amount: 0.2 }"
            :transition="{ duration: 1.2, ease: 'easeInOut' }"
          />
          <Motion v-for="(t, i) in timeline" :key="t.when" as="li" v-bind="reveal(i + 1, -20)" class="relative">
            <span
              class="absolute -left-8 top-1 size-4 rounded-full border-2 border-island-accent bg-island-mist dark:border-island-lilac dark:bg-island-night"
              :class="i === timeline.length - 1 && 'bg-island-accent! dark:bg-island-lilac!'"
            />
            <p class="font-head text-sm text-island-accent dark:text-island-lilac">{{ t.when }}</p>
            <p class="text-lg font-semibold">{{ t.title }}</p>
            <p v-if="t.sub" class="text-sm opacity-70">{{ t.sub }}</p>
          </Motion>
        </ol>
      </div>

      <Motion v-bind="reveal(1)" class="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-3">
        <button
          v-for="(m, i) in tiles"
          :key="i"
          type="button"
          class="tile tile-idle group overflow-hidden focus-visible:ring-2 ring-island-accent"
          :class="i === 0 && 'row-span-2'"
          :aria-label="`Xem ${m.title}`"
          @click="open = i"
        >
          <img
            v-if="m.src"
            :src="m.src"
            :alt="m.title"
            loading="lazy"
            class="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span v-else class="grid size-full place-items-center">
            <span class="i-tabler-photo text-4xl text-island-accent/60 dark:text-island-lilac/60" />
          </span>
            <span
    v-if="i === tiles.length - 1 && memories.length > tiles.length"
    class="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-medium text-white backdrop-blur"
  >
    +{{ memories.length - tiles.length }}
  </span>
        </button>
      </Motion>
    </section>

    <!-- 3. Dự án -->
    <section class="pb-24 pt-10">
      <Motion as="h2" v-bind="reveal()" class="font-head text-4xl font-semibold">Dự án</Motion>
      <div class="mt-8 flex flex-wrap gap-4">
        <Motion
          v-for="(p, i) in projects"
          :key="p.name"
          as="article"
          v-bind="reveal(i)"
          class="panel flex min-w-64 flex-1 basis-72 flex-col gap-3"
        >
          <span :class="p.icon" class="text-3xl text-island-accent dark:text-island-lilac" />
          <h3 class="font-head text-xl font-semibold">{{ p.name }}</h3>
          <p class="opacity-80">{{ p.desc }}</p>
          <div class="mt-auto flex flex-wrap gap-2 pt-2">
            <span v-for="t in p.tags" :key="t" class="rounded-md bg-island-accent/10 px-2 py-0.5 text-xs dark:bg-white/6">
              {{ t }}
            </span>
          </div>
        </Motion>
      </div>
    </section>

    <!-- Xem ảnh + kỉ niệm bên cạnh -->
    <DialogRoot :open="open !== null" @update:open="(v) => { if (!v) open = null }">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <DialogContent
          class="dlg fixed left-1/2 top-1/2 z-50 grid max-h-[90svh] w-[min(62rem,92vw)] -translate-x-1/2 -translate-y-1/2 gap-5 overflow-auto rounded-3xl border border-white/70 bg-island-mist p-4 text-island-ink shadow-2xl md:grid-cols-5 lg:p-6 dark:border-white/12 dark:bg-island-panel dark:text-white"
          @keydown.left.prevent="step(-1)"
          @keydown.right.prevent="step(1)"
        >
          <div class="md:col-span-3">
            <img v-if="cur.src" :src="cur.src" :alt="cur.title" class="aspect-[4/3] w-full rounded-2xl object-cover" />
            <div v-else class="grid aspect-[4/3] place-items-center rounded-2xl bg-island-accent/10 dark:bg-white/6">
              <span class="i-tabler-photo text-6xl text-island-accent/50 dark:text-island-lilac/60" />
            </div>
          </div>

          <div class="flex flex-col md:col-span-2">
            <DialogTitle class="font-head text-2xl font-semibold">{{ cur.title }}</DialogTitle>
            <p class="mt-1 text-sm text-island-accent dark:text-island-lilac">{{ cur.date }}</p>
            <DialogDescription class="mt-4 leading-relaxed opacity-80">{{ cur.text }}</DialogDescription>
            <div class="mt-auto flex items-center justify-between pt-6">
              <div class="flex gap-2">
                <button type="button" class="pill pill-idle" aria-label="Ảnh trước" @click="step(-1)">
                  <span class="i-tabler-chevron-left" />
                </button>
                <button type="button" class="pill pill-idle" aria-label="Ảnh sau" @click="step(1)">
                  <span class="i-tabler-chevron-right" />
                </button>
              </div>
              <span class="text-sm opacity-60">{{ (open ?? 0) + 1 }} / {{ memories.length }}</span>
            </div>
          </div>

          <DialogClose class="pill pill-idle absolute right-3 top-3" aria-label="Đóng">
            <span class="i-tabler-x" />
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>

<style scoped>
/* Laptop: phần giới thiệu vừa khít 100vh trừ navbar.
   Khai báo --nav-h (chiều cao navbar + khoảng cách) ở default.vue, ví dụ :root { --nav-h: 5.5rem } */
@media (min-width: 1024px) {
  .hero {
    min-height: calc(100svh - var(--nav-h, 6rem));
  }
}

/* Chữ "Lộc": font viết tay có hỗ trợ tiếng Việt, @nuxt/fonts tự tải */
.name {
  font-family: 'Dancing Script', cursive;
  font-weight: 400;
  font-size: 1.4em;
  line-height: 1;
}

/* Bản sao tím của ảnh: dùng chính SVG làm mặt nạ, trôi chậm */
.echo {
  -webkit-mask: var(--mask) center / contain no-repeat;
  mask: var(--mask) center / contain no-repeat;
  translate: var(--x) var(--y);
  animation: drift 7s ease-in-out infinite alternate;
}
@keyframes drift {
  to {
    translate: calc(var(--x) * 1.6) calc(var(--y) * 1.6);
  }
}

.caret {
  display: inline-block;
  width: 2px;
  height: 1.1em;
  margin-left: 2px;
  vertical-align: -0.15em;
  background: currentColor;
  animation: blink 1s steps(2) infinite;
}
@keyframes blink {
  to {
    opacity: 0;
  }
}

.dlg[data-state='open'] {
  animation: pop 0.2s ease-out;
}
@keyframes pop {
  from {
    opacity: 0;
    scale: 0.96;
  }
}

@media (prefers-reduced-motion: reduce) {
  .echo,
  .caret,
  .dlg {
    animation: none;
  }
}
</style>
